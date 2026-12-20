import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/data';
import { DashboardService } from '../services/dashboard.service';

type AutomaticRule = {
  category: string;
  enabled: boolean;
  title: string;
  body: string;
  triggerMinutes: number[];
  maxReminders: number;
  repeatEveryMinutes: number | null;
  timingText: string;
  saving?: boolean;
};

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="page">
      <header class="page-header">
        <div>
          <p class="eyebrow">STUDENT COMMUNICATION</p>
          <h1>Notifications</h1>
          <p class="intro">Send a message now or manage automatic reminders.</p>
        </div>
        <button class="quiet-button" type="button" (click)="refresh()" [disabled]="busy">Refresh</button>
      </header>

      <nav class="main-tabs" aria-label="Notification tools">
        <button type="button" [class.active]="section==='manual'" (click)="section='manual'">Send a notification</button>
        <button type="button" [class.active]="section==='automatic'" (click)="section='automatic'">Automatic reminders</button>
      </nav>

      <p *ngIf="message" class="feedback" role="status">{{message}}</p>

      <section *ngIf="section==='manual'" class="content-grid">
        <form class="panel compose-panel" (ngSubmit)="create()">
          <div class="panel-heading">
            <div><h2>New notification</h2><p>Choose who receives your message.</p></div>
          </div>

          <label>Title<input name="title" [(ngModel)]="title" maxlength="100" required placeholder="A short, clear title"></label>
          <label>Message<textarea name="body" [(ngModel)]="body" maxlength="500" required placeholder="Write your message to students"></textarea><small class="field-hint">{{body.length}} / 500 characters</small></label>
          <div class="form-row">
            <label>Category<select name="type" [(ngModel)]="type"><option>ANNOUNCEMENT</option><option>LEARNING</option><option>CHALLENGE</option><option>ACHIEVEMENT</option><option>REMINDER</option><option>IMPORTANT</option></select></label>
            <label>Audience<select name="target" [(ngModel)]="targetType"><option value="ALL">All students</option><option value="GRADE">By grade</option><option value="SCHOOL">By school</option></select></label>
          </div>

          <label *ngIf="targetType==='GRADE'">Grade<select name="grade" [(ngModel)]="gradeId" required><option [ngValue]="null" disabled>Select a grade</option><option *ngFor="let grade of grades" [ngValue]="grade.id">{{grade.name}}</option></select></label>
          <ng-container *ngIf="targetType==='SCHOOL'">
            <div class="form-row">
              <label>Region<select name="region" [(ngModel)]="schoolRegion" (ngModelChange)="onSchoolRegionChange()" required><option value="">Select region</option><option *ngFor="let region of regions" [value]="region">{{region}}</option></select></label>
              <label *ngIf="schoolRegion">District<select name="district" [(ngModel)]="schoolDistrict" (ngModelChange)="onSchoolDistrictChange()" required><option value="">Select district</option><option *ngFor="let district of districts" [value]="district">{{district}}</option></select></label>
            </div>
            <ng-container *ngIf="schoolDistrict">
              <label>Find a school<input name="schoolSearch" [(ngModel)]="schoolSearch" (ngModelChange)="onSchoolSearchChange()" placeholder="Search by school name or code" autocomplete="off"></label>
              <label>School<select name="school" [(ngModel)]="schoolCode" required><option value="">Select a school</option><option *ngFor="let school of schools" [value]="school.schoolCode">{{school.name}} · {{school.schoolCode}}</option></select><small *ngIf="!schools.length" class="field-hint">No matching schools found.</small></label>
            </ng-container>
          </ng-container>

          <div class="form-actions"><button class="secondary-button" type="button" (click)="save(false)" [disabled]="busy">Save draft</button><button class="primary-button" type="submit" [disabled]="busy">{{busy ? 'Sending…' : 'Send now'}}</button></div>
          <p class="helper">You’ll be asked to confirm before the message is sent.</p>
        </form>

        <section class="panel history-panel">
          <div class="panel-heading"><div><h2>Recent notifications</h2><p>Drafts and sent messages</p></div><span class="count-badge">{{items.length}}</span></div>
          <p *ngIf="!items.length" class="empty-state">No notifications yet. Your drafts and sent messages will appear here.</p>
          <article *ngFor="let item of items" class="manual-item">
            <div class="manual-item-copy"><strong>{{item.title}}</strong><span>{{item.type}} · {{item._count?.recipients ?? 0}} recipients</span></div>
            <div class="manual-item-action"><span class="status" [ngClass]="statusClass(item.status)">{{statusLabel(item.status)}}</span><button *ngIf="item.status==='DRAFT' || item.status==='SCHEDULED'" class="text-button" type="button" (click)="send(item.id)">Send</button></div>
          </article>
        </section>
      </section>

      <section *ngIf="section==='automatic'" class="automatic-section">
        <div class="automatic-heading"><div><h2>Automatic reminders</h2><p>These rules run automatically in the backend. They stay off until you enable and save them.</p></div><span class="enabled-summary">{{enabledRuleCount}} of 3 active</span></div>
        <nav class="sub-tabs" aria-label="Automatic reminder views"><button type="button" [class.active]="automaticView==='rules'" (click)="automaticView='rules';editingCategory=null">Rules</button><button type="button" [class.active]="automaticView==='history'" (click)="automaticView='history';editingCategory=null">Reminder history</button></nav>

        <ng-container *ngIf="automaticView==='rules'">
          <div *ngIf="!editingRule" class="rule-list">
            <article *ngFor="let rule of automaticRules" class="rule-card">
              <div class="rule-icon" aria-hidden="true">{{ruleIcon(rule.category)}}</div>
              <div class="rule-summary"><div class="rule-title-row"><h3>{{categoryName(rule.category)}}</h3><span class="status" [ngClass]="rule.enabled ? 'status-enabled' : 'status-disabled'">{{rule.enabled ? 'Enabled' : 'Off'}}</span></div><p>{{ruleDescription(rule.category)}}</p><small>{{rule.timingText || 'No timings set'}} · Up to {{rule.maxReminders}} reminders</small></div>
              <button type="button" class="secondary-button configure-button" (click)="editRule(rule)">{{rule.enabled ? 'Manage' : 'Set up'}}</button>
            </article>
          </div>

          <form *ngIf="editingRule" class="panel rule-editor" (ngSubmit)="saveRule(editingRule)">
            <button type="button" class="back-button" (click)="editingCategory=null">← All reminder rules</button>
            <div class="editor-heading"><div><p class="eyebrow">RULE SETTINGS</p><h2>{{categoryName(editingRule.category)}}</h2><p>{{ruleDescription(editingRule.category)}}</p></div><label class="switch-row"><input type="checkbox" [(ngModel)]="editingRule.enabled" [name]="editingRule.category + '-enabled'"><span>{{editingRule.enabled ? 'Enabled' : 'Off'}}</span></label></div>
            <div class="form-row">
              <label>Notification title<input [(ngModel)]="editingRule.title" [name]="editingRule.category + '-title'" maxlength="100" required></label>
              <label>Maximum reminders<input type="number" min="1" max="12" [(ngModel)]="editingRule.maxReminders" [name]="editingRule.category + '-max'" required></label>
            </div>
            <label>Message<textarea [(ngModel)]="editingRule.body" [name]="editingRule.category + '-body'" maxlength="500" required></textarea><small *ngIf="editingRule.category==='INCOMPLETE_REGISTRATION'" class="field-hint">Include {{ '{missingInfo}' }} so the reminder tells each learner what is missing.</small><small *ngIf="editingRule.category==='SUBSCRIPTION_EXPIRY'" class="field-hint">Include {{ '{expiryMessage}' }} to show when the subscription expires.</small></label>
            <label>When should reminders be sent?<input [(ngModel)]="editingRule.timingText" [name]="editingRule.category + '-timing'" placeholder="{{timingPlaceholder(editingRule.category)}}" required><small class="field-hint">{{timingHelp(editingRule.category)}}</small></label>
            <label *ngIf="editingRule.category==='INACTIVE_LEARNER'">Repeat after (minutes, optional)<input type="number" min="1" max="525600" [(ngModel)]="editingRule.repeatEveryMinutes" [name]="editingRule.category + '-repeat'"></label>
            <div class="editor-actions"><button type="button" class="secondary-button" (click)="editingCategory=null">Cancel</button><button class="primary-button" type="submit" [disabled]="editingRule.saving">{{editingRule.saving ? 'Saving…' : 'Save reminder rule'}}</button></div>
          </form>
        </ng-container>

        <section *ngIf="automaticView==='history'" class="panel automatic-history">
          <div class="panel-heading"><div><h2>Reminder history</h2><p>See who received a reminder and its delivery status.</p></div><button type="button" class="quiet-button" (click)="loadAutomatic()">Refresh</button></div>
          <p *ngIf="!automaticHistory.length" class="empty-state">No automatic reminders have been processed yet.</p>
          <div *ngIf="automaticHistory.length" class="history-table-wrap"><table><thead><tr><th>Reminder</th><th>Recipient</th><th>Scheduled</th><th>Status</th><th>Details</th></tr></thead><tbody><tr *ngFor="let row of automaticHistory"><td>{{categoryName(row.category)}}</td><td>{{row.recipient}}</td><td>{{row.scheduledAt | date:'medium'}}</td><td><span class="status" [ngClass]="statusClass(row.status)">{{statusLabel(row.status)}}</span></td><td>{{row.failureReason || '—'}}</td></tr></tbody></table></div>
        </section>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;width:calc(100% - 15.5rem);margin-left:15.5rem;min-height:100vh;box-sizing:border-box;color:#f4f1ff}
    .page{width:100%;max-width:1220px;margin:0 auto;padding:2rem 2.25rem 3rem;box-sizing:border-box}
    .page-header,.panel-heading,.automatic-heading,.editor-heading,.rule-title-row{display:flex;align-items:center;justify-content:space-between;gap:1rem}
    .page-header{margin-bottom:1.5rem}.eyebrow{margin:0 0 .35rem;color:#a9a2e9;font-size:.7rem;font-weight:800;letter-spacing:.16em}h1{margin:0;font-size:2rem;letter-spacing:-.03em}h2{margin:0;font-size:1.15rem}h3{margin:0;font-size:1rem}.intro,.panel-heading p,.automatic-heading p,.editor-heading p{margin:.35rem 0 0;color:#aaa5c4;font-size:.88rem}
    button,input,textarea,select{font:inherit}.main-tabs,.sub-tabs{display:flex;gap:.45rem;border-bottom:1px solid #30265c}.main-tabs{margin-bottom:1.25rem}.main-tabs button,.sub-tabs button{border:0;border-bottom:2px solid transparent;padding:.8rem 1rem;background:transparent;color:#aaa5c4;font-weight:700;cursor:pointer}.main-tabs button.active,.sub-tabs button.active{border-bottom-color:#a99bff;color:#fff}.main-tabs button.active{background:linear-gradient(180deg,transparent,rgba(122,103,229,.12))}
    .content-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,.82fr);align-items:start;gap:1rem}.panel{min-width:0;padding:1.3rem;border:1px solid #30265c;border-radius:16px;background:linear-gradient(145deg,#19113d,#140d30)}.compose-panel{display:grid;gap:.85rem}.panel-heading{margin-bottom:.35rem}.panel-heading p{font-size:.82rem}.count-badge,.enabled-summary{padding:.35rem .65rem;border:1px solid #40356f;border-radius:999px;color:#d6d0f4;font-size:.76rem;white-space:nowrap}
    label{display:grid;gap:.4rem;color:#d7d2eb;font-size:.83rem;font-weight:700}input:not([type=checkbox]),textarea,select{width:100%;min-width:0;box-sizing:border-box;padding:.7rem .75rem;border:1px solid #43396f;border-radius:9px;outline:none;background:#100a29;color:#fff}input:focus,textarea:focus,select:focus{border-color:#a99bff;box-shadow:0 0 0 3px rgba(169,155,255,.12)}textarea{min-height:105px;resize:vertical}.field-hint,.helper{color:#938db5;font-size:.74rem;font-weight:400}.field-hint{margin-top:-.2rem}.form-row{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}.form-actions,.editor-actions{display:flex;justify-content:flex-end;gap:.55rem;padding-top:.25rem}.primary-button,.secondary-button,.quiet-button{min-height:2.55rem;padding:.65rem .95rem;border-radius:9px;font-size:.82rem;font-weight:800;cursor:pointer}.primary-button{border:1px solid #a99bff;background:#8573ef;color:#fff}.primary-button:hover:not(:disabled){background:#9686ff}.secondary-button{border:1px solid #42386d;background:#211943;color:#e6e1fa}.secondary-button:hover:not(:disabled),.quiet-button:hover:not(:disabled){background:#2a2150}.quiet-button{border:1px solid #42386d;background:transparent;color:#d4cee9}.primary-button:disabled,.secondary-button:disabled,.quiet-button:disabled{opacity:.55;cursor:wait}.helper{margin:0;text-align:right}
    .history-panel{padding-top:1.2rem}.empty-state{padding:1.5rem .5rem;color:#938db5;text-align:center;font-size:.84rem}.manual-item{display:flex;align-items:center;justify-content:space-between;gap:.65rem;padding:.9rem 0;border-bottom:1px solid rgba(68,58,112,.55)}.manual-item:last-child{border-bottom:0}.manual-item-copy{display:grid;gap:.3rem;min-width:0}.manual-item-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.85rem}.manual-item-copy span{color:#938db5;font-size:.72rem}.manual-item-action{display:flex;align-items:center;gap:.65rem}.text-button,.back-button{border:0;background:transparent;color:#beb3ff;font-size:.78rem;font-weight:800;cursor:pointer}.text-button:hover,.back-button:hover{text-decoration:underline}.status{display:inline-flex;align-items:center;gap:.35rem;padding:.28rem .55rem;border:1px solid transparent;border-radius:999px;font-size:.68rem;font-weight:800;white-space:nowrap}.status-enabled,.status-delivered{border-color:#286349;background:rgba(28,110,68,.2);color:#9be4bc}.status-disabled,.status-skipped{border-color:#51486f;background:rgba(74,66,103,.2);color:#c0bad5}.status-failed,.status-unknown{border-color:#7a3944;background:rgba(132,49,64,.2);color:#ffb4bb}.status-pending,.status-accepted,.status-processing{border-color:#65558f;background:rgba(102,84,150,.2);color:#d5c6ff}.status-draft{border-color:#665a86;background:rgba(93,81,132,.2);color:#d1c7f2}
    .feedback{margin:0 0 1rem;padding:.7rem .9rem;border:1px solid #514580;border-radius:9px;background:rgba(122,103,229,.1);color:#ded7ff;font-size:.84rem}.automatic-heading{margin:.25rem 0 1rem}.automatic-heading p{max-width:590px}.sub-tabs{margin-bottom:1rem}.rule-list{display:grid;gap:.65rem}.rule-card{display:flex;align-items:center;gap:.85rem;padding:1rem;border:1px solid #30265c;border-radius:14px;background:#171039}.rule-icon{display:grid;place-items:center;flex:0 0 2.5rem;height:2.5rem;border-radius:10px;background:#282052;color:#c9bdff;font-size:1rem;font-weight:900}.rule-summary{flex:1;min-width:0}.rule-title-row{justify-content:flex-start;flex-wrap:wrap}.rule-summary p{margin:.3rem 0;color:#aaa5c4;font-size:.8rem}.rule-summary small{color:#8f88b2;font-size:.73rem}.configure-button{flex:0 0 auto}.rule-editor{max-width:780px;margin:0 auto}.back-button{padding:0 0 .9rem}.editor-heading{align-items:flex-start;padding:.6rem 0 1rem;margin-bottom:.7rem;border-bottom:1px solid #30265c}.editor-heading .eyebrow{margin-bottom:.25rem}.switch-row{display:flex;align-items:center;gap:.5rem;padding:.5rem .65rem;border:1px solid #42386d;border-radius:9px;background:#100a29;white-space:nowrap}.switch-row input{accent-color:#8d7cf5}.rule-editor>label,.rule-editor>.form-row{margin:.8rem 0}.rule-editor .editor-actions{margin-top:1.1rem}.automatic-history{margin-top:.15rem}.history-table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:.78rem}th,td{padding:.75rem .55rem;border-bottom:1px solid #30265c;text-align:left;vertical-align:middle}th{color:#a9a2c8;font-size:.68rem;letter-spacing:.07em;text-transform:uppercase}td{color:#e1ddef}td:last-child{min-width:150px;color:#aaa5c4}.automatic-history .panel-heading{margin-bottom:.5rem}
    @media(max-width:1100px){:host{width:100%;margin-left:0}.page{padding:4.5rem 1.25rem 2rem}}
    @media(max-width:760px){.content-grid{grid-template-columns:1fr}.page{padding-right:1rem;padding-left:1rem}.page-header{align-items:flex-start}.form-row{grid-template-columns:1fr}.automatic-heading{align-items:flex-start}.rule-card{align-items:flex-start;flex-wrap:wrap}.rule-summary{min-width:calc(100% - 4rem)}.configure-button{margin-left:3.35rem}.history-table-wrap{margin-right:-.6rem}.main-tabs button{flex:1;padding:.7rem .4rem;font-size:.8rem}}
  `],
})
export class Notifications implements OnInit {
  private api = inject(AuthService);
  private dashboard = inject(DashboardService);
  items: any[] = [];
  automaticRules: AutomaticRule[] = [];
  automaticHistory: any[] = [];
  grades: Array<{ id: number; name: string }> = [];
  regions: string[] = [];
  districts: string[] = [];
  schools: Array<{ schoolCode: string; name: string }> = [];
  schoolRegion = '';
  schoolDistrict = '';
  schoolSearch = '';
  private schoolSearchRequest = 0;
  title = '';
  body = '';
  type = 'ANNOUNCEMENT';
  targetType = 'ALL';
  gradeId: number | null = null;
  schoolCode = '';
  busy = false;
  message = '';
  section: 'manual' | 'automatic' = 'manual';
  automaticView: 'rules' | 'history' = 'rules';
  editingCategory: string | null = null;

  get editingRule(): AutomaticRule | null {
    return this.automaticRules.find((rule) => rule.category === this.editingCategory) ?? null;
  }

  get enabledRuleCount(): number {
    return this.automaticRules.filter((rule) => rule.enabled).length;
  }

  ngOnInit(): void {
    this.refresh();
    this.dashboard.getGrades().subscribe({
      next: (response) => {
        const list = Array.isArray(response) ? response : response?.grades ?? response?.data?.grades ?? response?.data ?? [];
        this.grades = list.filter((grade: any) => Number.isFinite(Number(grade?.id)) && grade?.name).map((grade: any) => ({ id: Number(grade.id), name: String(grade.name) }));
      },
      error: () => { this.message = 'Unable to load grades.'; },
    });
    this.api.getSchoolRegions().subscribe({
      next: (response) => { this.regions = response?.regions ?? []; },
      error: () => { this.message = 'Unable to load school regions.'; },
    });
  }

  refresh(): void {
    this.load();
    this.loadAutomatic();
  }

  loadAutomatic(): void {
    this.api.getAutomaticNotificationRules().subscribe({
      next: (response) => {
        this.automaticRules = (response.rules ?? []).map((rule: any) => ({ ...rule, timingText: (rule.triggerMinutes ?? []).map((minutes: number) => this.formatMinutes(minutes)).join(', ') }));
      },
      error: () => { this.message = 'Unable to load automatic notification rules.'; },
    });
    this.api.getAutomaticNotificationHistory().subscribe({
      next: (response) => { this.automaticHistory = response.history ?? []; },
      error: () => { this.message = 'Unable to load automatic notification history.'; },
    });
  }

  categoryName(category: string): string {
    return ({ INCOMPLETE_REGISTRATION: 'Incomplete registration', INACTIVE_LEARNER: 'Inactive learner', SUBSCRIPTION_EXPIRY: 'Subscription expiry' } as Record<string, string>)[category] ?? category;
  }

  ruleIcon(category: string): string {
    return ({ INCOMPLETE_REGISTRATION: '1', INACTIVE_LEARNER: '2', SUBSCRIPTION_EXPIRY: '3' } as Record<string, string>)[category] ?? '•';
  }

  ruleDescription(category: string): string {
    return ({
      INCOMPLETE_REGISTRATION: 'Remind learners to finish setting up their account.',
      INACTIVE_LEARNER: 'Reach learners who have not played recently.',
      SUBSCRIPTION_EXPIRY: 'Let learners know before their subscription expires.',
    } as Record<string, string>)[category] ?? '';
  }

  editRule(rule: AutomaticRule): void {
    this.editingCategory = rule.category;
    this.message = '';
  }

  statusClass(status: string): string {
    const normalized = String(status ?? '').toLowerCase();
    if (normalized.includes('deliver') || normalized === 'sent') return 'status-delivered';
    if (normalized.includes('accept')) return 'status-accepted';
    if (normalized.includes('fail') || normalized.includes('unknown')) return 'status-failed';
    if (normalized.includes('skip')) return 'status-skipped';
    if (normalized.includes('pending') || normalized.includes('process') || normalized.includes('submit')) return 'status-pending';
    return 'status-draft';
  }

  statusLabel(status: string): string {
    return String(status ?? 'UNKNOWN').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  timingPlaceholder(category: string): string {
    return category === 'SUBSCRIPTION_EXPIRY' ? '7d, 1d, 0d' : category === 'INCOMPLETE_REGISTRATION' ? '30m, 24h' : '3d, 7d';
  }

  timingHelp(category: string): string {
    return category === 'SUBSCRIPTION_EXPIRY' ? 'Enter time before expiry, such as 7d, 1d, 0d.' : 'Enter elapsed time, such as 30m, 24h, or 7d.';
  }

  private formatMinutes(value: number): string {
    if (value % 1440 === 0) return `${value / 1440}d`;
    if (value % 60 === 0) return `${value / 60}h`;
    return `${value}m`;
  }

  private parseTiming(text: string): number[] {
    return text.split(',').map((value) => {
      const match = value.trim().match(/^(\d+(?:\.\d+)?)(m|h|d)$/i);
      if (!match) throw new Error('Use times like 30m, 24h, or 7d, separated by commas.');
      const amount = Number(match[1]);
      return Math.round(amount * ({ m: 1, h: 60, d: 1440 }[match[2].toLowerCase() as 'm' | 'h' | 'd']));
    });
  }

  saveRule(rule: AutomaticRule): void {
    try {
      rule.saving = true;
      const triggerMinutes = this.parseTiming(rule.timingText);
      this.api.updateAutomaticNotificationRule(rule.category, {
        enabled: rule.enabled,
        title: rule.title,
        body: rule.body,
        triggerMinutes,
        maxReminders: Number(rule.maxReminders),
        repeatEveryMinutes: rule.category === 'INACTIVE_LEARNER' && rule.repeatEveryMinutes != null ? Number(rule.repeatEveryMinutes) : null,
      }).subscribe({
        next: (response) => {
          Object.assign(rule, response.rule, { timingText: rule.timingText });
          this.message = `${this.categoryName(rule.category)} settings saved.`;
          rule.saving = false;
          this.editingCategory = null;
        },
        error: (error) => {
          this.message = error.error?.message ?? 'Unable to save reminder settings.';
          rule.saving = false;
        },
      });
    } catch (error) {
      this.message = error instanceof Error ? error.message : 'Check the reminder timings and try again.';
      rule.saving = false;
    }
  }

  onSchoolRegionChange(): void {
    this.schoolDistrict = ''; this.schoolCode = ''; this.schoolSearch = ''; this.districts = []; this.schools = [];
    if (!this.schoolRegion) return;
    this.api.getSchoolDistricts(this.schoolRegion).subscribe({ next: (response) => { this.districts = response?.districts ?? []; }, error: () => { this.message = 'Unable to load school districts.'; } });
  }

  onSchoolDistrictChange(): void { this.schoolCode = ''; this.schoolSearch = ''; this.schools = []; this.searchSchools(); }
  onSchoolSearchChange(): void { this.schoolCode = ''; this.searchSchools(); }

  private searchSchools(): void {
    if (!this.schoolRegion || !this.schoolDistrict) return;
    const request = ++this.schoolSearchRequest;
    this.api.getSchools({ region: this.schoolRegion, district: this.schoolDistrict, search: this.schoolSearch.trim() || undefined, limit: 1000 }).subscribe({
      next: (response) => { if (request === this.schoolSearchRequest) this.schools = response?.schools ?? []; },
      error: () => { if (request === this.schoolSearchRequest) this.message = 'Unable to load schools.'; },
    });
  }

  load(): void {
    this.api.listNotifications().subscribe({ next: (response) => { this.items = response.notifications ?? []; }, error: () => { this.message = 'Unable to load notifications.'; } });
  }

  payload(sendNow: boolean): any {
    return { title: this.title, body: this.body, type: this.type, targetType: this.targetType, targetCriteria: this.targetType === 'GRADE' ? { gradeId: this.gradeId } : this.targetType === 'SCHOOL' ? { schoolCode: this.schoolCode } : {}, data: { type: 'inbox' }, sendNow };
  }

  save(sendNow: boolean): void {
    if (!this.title.trim() || !this.body.trim()) return;
    this.busy = true; this.message = '';
    this.api.createNotification(this.payload(sendNow)).subscribe({
      next: (response) => { this.message = `Saved for ${response.recipientCount} students.`; this.title = ''; this.body = ''; this.load(); this.busy = false; },
      error: (error) => { this.message = error.error?.message ?? 'Unable to save notification.'; this.busy = false; },
    });
  }

  create(): void {
    if (window.confirm(`Send “${this.title}” to the selected audience now?`)) this.save(true);
  }

  send(id: string): void {
    if (!window.confirm('Send this notification now?')) return;
    this.api.sendNotification(id).subscribe({ next: () => { this.message = 'Notification sent.'; this.load(); }, error: () => { this.message = 'Unable to send notification.'; } });
  }
}
