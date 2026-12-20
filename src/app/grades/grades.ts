import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DashboardService } from '../services/dashboard.service';
import { I18nService } from '../services/i18n.service';

type ApiRecord = Record<string, unknown>;

interface Grade {
  id: number;
  name: string;
  code: string;
  level: number;
  stage: string;
  active: boolean;
  subjectsCount: number;
  levelsCount: number;
  questionsCount: number;
}

interface Subject {
  id: number;
  name: string;
  code: string;
  gradeSubjects?: Array<{ id: number; gradeId: number }>;
}

interface Level {
  id: number;
  gradeSubject?: unknown;
  gradeSubjectTopic?: unknown;
}

@Component({
  selector: 'app-grades',
  imports: [CommonModule, FormsModule],
  templateUrl: './grades.html',
  styleUrls: ['./grades.scss']
})
export class Grades implements OnInit {
  private readonly router = inject(Router);
  private readonly dashboardService = inject(DashboardService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly i18nService = inject(I18nService);

  protected readonly t = this.i18nService.t.bind(this.i18nService);

  grades: Grade[] = [];
  loading = true;
  error: string | null = null;
  actionError: string | null = null;
  deletingGradeId: number | null = null;
  addingGrade = false;
  newGrade = {
    name: '',
    code: '',
    level: 0,
    stage: 'PRIMARY',
    active: true,
  };

  ngOnInit(): void {
    this.loadGradesData();
  }

  loadGradesData(): void {
    this.loading = true;
    this.error = null;
    forkJoin({
      grades: this.dashboardService.getGrades(),
      subjects: this.dashboardService.getSubjects(),
      levels: this.dashboardService.getLevels(),
    }).subscribe({
      next: ({ grades, subjects, levels }) => {
        const gradeList = this.extractList<any>(grades, 'grades');
        const subjectList = this.extractList<Subject>(subjects, 'subjects');
        const levelList = this.extractList<Level>(levels, 'levels');
        const subjectsByGrade = new Map<number, number>();
        for (const subject of subjectList) {
          for (const gradeSubject of subject.gradeSubjects ?? []) {
            const gradeId = this.getId(gradeSubject, 'gradeId');
            if (gradeId !== undefined) {
              subjectsByGrade.set(gradeId, (subjectsByGrade.get(gradeId) ?? 0) + 1);
            }
          }
        }
        this.finishLoading(gradeList, subjectsByGrade, levelList);
      },
      error: (err) => this.failLoading(err),
    });
  }

  private finishLoading(
    grades: any[],
    subjectsByGrade: Map<number, number>,
    levels: Level[],
  ): void {
    this.grades = this.withCounts(grades, subjectsByGrade, levels);
    this.loading = false;
    this.changeDetectorRef.markForCheck();
  }

  private failLoading(err: Error): void {
    this.error = `Failed to load grades: ${err.message || 'Unknown error'}`;
    this.loading = false;
    console.error('Error loading grades:', err);
    this.changeDetectorRef.markForCheck();
  }

  private withCounts(
    grades: any[],
    subjectsByGrade: Map<number, number>,
    levels: Level[],
  ): Grade[] {
    const levelsCount = new Map<number, number>();

    for (const level of levels) {
      const gradeId = this.getGradeId(level);
      if (gradeId !== undefined) {
        levelsCount.set(gradeId, (levelsCount.get(gradeId) ?? 0) + 1);
      }
    }

    return grades.map((grade) => {
      const gradeId = this.getId(grade, 'id');
      return {
        id: gradeId ?? 0,
        name: grade.name,
        code: grade.code,
        level: grade.level,
        stage: grade.stage,
        active: grade.active,
        subjectsCount: gradeId === undefined ? 0 : subjectsByGrade.get(gradeId) ?? 0,
        levelsCount: gradeId === undefined ? 0 : levelsCount.get(gradeId) ?? 0,
        questionsCount: 0,
      };
    });
  }

  private getGradeId(value: unknown): number | undefined {
    if (!this.isRecord(value)) return undefined;

    const directGradeSubject = value['gradeSubject'];
    const gradeSubjectTopic = value['gradeSubjectTopic'];
    const nestedGradeSubject = this.isRecord(gradeSubjectTopic)
      ? gradeSubjectTopic['gradeSubject']
      : undefined;
    const gradeSubject = this.isRecord(directGradeSubject)
      ? directGradeSubject
      : this.isRecord(nestedGradeSubject)
        ? nestedGradeSubject
        : undefined;

    return gradeSubject && this.isRecord(gradeSubject['grade'])
      ? this.getId(gradeSubject['grade'], 'id')
      : undefined;
  }

  private extractList<T>(response: unknown, key: string): T[] {
    if (Array.isArray(response)) return response as T[];
    if (!this.isRecord(response)) return [];
    if (Array.isArray(response[key])) return response[key] as T[];

    const data = response['data'];
    if (Array.isArray(data)) return data as T[];
    return this.isRecord(data) && Array.isArray(data[key]) ? data[key] as T[] : [];
  }

  private getId(record: object, ...keys: string[]): number | undefined {
    const values = record as ApiRecord;
    for (const key of keys) {
      const value = values[key];
      if (typeof value === 'number') return value;
      if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
        return Number(value);
      }
    }
    return undefined;
  }

  private isRecord(value: unknown): value is ApiRecord {
    return typeof value === 'object' && value !== null;
  }

  showAddGrade(): void {
    if (!this.addingGrade) {
      this.addingGrade = true;
      this.newGrade = { name: '', code: '', level: 0, stage: 'PRIMARY', active: true };
    }
  }

  hideAddGrade(): void {
    this.addingGrade = false;
    this.newGrade = { name: '', code: '', level: 0, stage: 'PRIMARY', active: true };
  }

  createGrade(): void {
    const name = this.newGrade.name.trim();
    const code = this.newGrade.code.trim();
    if (!name || !code || this.addingGrade === false) return;

    this.actionError = null;
    this.dashboardService.createGrade({
      name,
      code,
      level: this.newGrade.level,
      stage: this.newGrade.stage,
      active: this.newGrade.active,
    }).subscribe({
      next: () => {
        this.hideAddGrade();
        this.loadGradesData();
      },
      error: (err) => {
        const message = err?.error?.message || err?.message || 'Please try again.';
        this.actionError = this.t('grades.error.create', { message });
        console.error('Error creating grade:', err);
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  editGrade(grade: Grade): void {
    const newName = prompt(this.t('grades.prompt.name'), grade.name);
    if (newName === null) return;

    const newCode = prompt(this.t('grades.prompt.code'), grade.code);
    if (newCode === null) return;

    const levelInput = prompt(this.t('grades.prompt.level'), grade.level.toString());
    if (levelInput === null) return;
    const level = parseInt(levelInput, 10);
    if (isNaN(level) || level < 0) {
      this.actionError = this.t('grades.validation.level');
      this.changeDetectorRef.markForCheck();
      return;
    }

    this.actionError = null;
    this.dashboardService.updateGrade(grade.id, {
      name: newName.trim() || grade.name,
      code: newCode.trim() || grade.code,
      level,
      stage: grade.stage,
      active: grade.active,
    }).subscribe({
      next: () => {
        this.loadGradesData();
      },
      error: (err) => {
        this.actionError = this.t('grades.error.update', { message: err.message || 'Please try again.' });
        console.error('Error updating grade:', err);
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  deleteGrade(grade: Grade): void {
    if (this.deletingGradeId !== null
      || !confirm(this.t('grades.confirm.delete', { name: grade.name }))) {
      return;
    }

    this.deletingGradeId = grade.id;
    this.actionError = null;
    this.dashboardService.deleteGrade(grade.id).subscribe({
      next: () => {
        this.grades = this.grades.filter((g) => g.id !== grade.id);
        this.deletingGradeId = null;
        this.changeDetectorRef.markForCheck();
      },
      error: (err) => {
        this.deletingGradeId = null;
        this.actionError = this.t('grades.error.delete', { message: err.message || 'Please try again.' });
        console.error('Error deleting grade:', err);
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  viewSubjects(gradeId: number): void {
    if (gradeId > 0) {
      this.router.navigate(['/subjects', gradeId]);
      return;
    }

    this.router.navigate(['/subjects']);
  }
}
