import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import { clearAdminToken, getAdminHeaders, getAdminToken } from './admin-token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl.replace(/\/+$/, '');

  private loginUrl = `${this.apiBaseUrl}/admin/login`;
  private registerUrl = `${this.apiBaseUrl}/admin/register`;
  private logoutUrl = `${this.apiBaseUrl}/admin/logout`;

  login(credentials: { email: string; password: string }): Observable<any> {
    return this.http.post<any>(this.loginUrl, credentials).pipe(timeout(15000));
  }

  register(userData: { name: string; email: string; password: string }): Observable<any> {
    return this.http.post<any>(this.registerUrl, userData).pipe(timeout(15000));
  }

  isLoggedIn(): boolean {
    return !!getAdminToken();
  }

  logout(): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.post<any>(this.logoutUrl, {}, { headers }).pipe(timeout(15000));
  }

  clearSession(): void {
    clearAdminToken();
  }

  listNotifications(): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/admin/notifications`, { headers: getAdminHeaders() }).pipe(timeout(15000));
  }

  createNotification(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiBaseUrl}/admin/notifications`, payload, { headers: getAdminHeaders() }).pipe(timeout(30000));
  }

  sendNotification(id: string): Observable<any> {
    return this.http.post<any>(`${this.apiBaseUrl}/admin/notifications/${encodeURIComponent(id)}/send`, {}, { headers: getAdminHeaders() }).pipe(timeout(30000));
  }

  getAutomaticNotificationRules(): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/admin/automatic-notifications/rules`, { headers: getAdminHeaders() }).pipe(timeout(15000));
  }

  updateAutomaticNotificationRule(category: string, rule: any): Observable<any> {
    return this.http.put<any>(`${this.apiBaseUrl}/admin/automatic-notifications/rules/${encodeURIComponent(category)}`, rule, { headers: getAdminHeaders() }).pipe(timeout(15000));
  }

  getAutomaticNotificationHistory(): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/admin/automatic-notifications/history`, { headers: getAdminHeaders() }).pipe(timeout(15000));
  }

  getUsers(page: number = 1, limit: number = 15): Observable<any> {
    const headers = getAdminHeaders();

    const params = { page: page.toString(), limit: limit.toString() };
    return this.http.get<any>(`${this.apiBaseUrl}/admin/users`, { headers, params }).pipe(timeout(15000));
  }

  deleteUser(userId: number): Observable<any> {
    const headers = getAdminHeaders();
    return this.http.delete<any>(`${this.apiBaseUrl}/admin/users/${userId}`, { headers }).pipe(timeout(15000));
  }

  getPayments(page: number = 1, limit: number = 25, filters: { status?: string; search?: string } = {}): Observable<any> {
    const headers = getAdminHeaders();
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (filters.status && filters.status !== 'ALL') params = params.set('status', filters.status);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<any>(`${this.apiBaseUrl}/admin/payments`, { headers, params }).pipe(timeout(15000));
  }

  reconcilePayment(paymentId: string): Observable<any> {
    const headers = getAdminHeaders();
    return this.http.post<any>(`${this.apiBaseUrl}/admin/payments/${encodeURIComponent(paymentId)}/reconcile`, {}, { headers }).pipe(timeout(30000));
  }

  getProfiles(page: number = 1, limit: number = 15): Observable<any> {
    const headers = getAdminHeaders();

    const params = { page: page.toString(), limit: limit.toString() };
    return this.http.get<any>(`${this.apiBaseUrl}/profiles`, { headers, params }).pipe(timeout(15000));
  }

  getUserById(userId: number): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.get<any>(`${this.apiBaseUrl}/admin/users/${userId}`, { headers }).pipe(timeout(15000));
  }

  getUserGameProfile(userId: number): Observable<any> {
    const headers = getAdminHeaders();
    return this.http.get<any>(`${this.apiBaseUrl}/profiles/me`, { headers, params: { userId: userId.toString() } }).pipe(timeout(15000));
  }

  getAdminUserStreak(userId: number): Observable<any> {
    const headers = getAdminHeaders();
    return this.http.get<any>(`${this.apiBaseUrl}/admin/users/${userId}/streak`, { headers }).pipe(timeout(15000));
  }

  getLeaderboards(params: { period?: string; metric?: string; page?: number; limit?: number; region?: string; district?: string } = {}): Observable<any> {
    const headers = getAdminHeaders();

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.metric) httpParams = httpParams.set('metric', params.metric);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params.region) httpParams = httpParams.set('region', params.region);
    if (params.district) httpParams = httpParams.set('district', params.district);

    return this.http.get<any>(`${this.apiBaseUrl}/leaderboards`, { headers, params: httpParams }).pipe(timeout(15000));
  }

  getSchoolRegions(): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/schools/regions`).pipe(timeout(15000));
  }

  getSchoolDistricts(region: string): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/schools/districts`, { params: { region } }).pipe(timeout(15000));
  }

  getSchools(params: { region?: string; district?: string; search?: string; page?: number; limit?: number } = {}): Observable<any> {
    let httpParams = new HttpParams();
    if (params.region) httpParams = httpParams.set('region', params.region);
    if (params.district) httpParams = httpParams.set('district', params.district);
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.page) httpParams = httpParams.set('page', params.page);
    if (params.limit) httpParams = httpParams.set('limit', params.limit);
    return this.http.get<any>(`${this.apiBaseUrl}/schools`, { params: httpParams }).pipe(timeout(15000));
  }

  getSchoolByCode(schoolCode: string): Observable<any> {
    return this.http.get<any>(`${this.apiBaseUrl}/schools/${encodeURIComponent(schoolCode)}`).pipe(timeout(15000));
  }

  getGradeLeaderboards(params: { period?: string; metric?: string; page?: number; limit?: number } = {}): Observable<any> {
    const headers = getAdminHeaders();

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.metric) httpParams = httpParams.set('metric', params.metric);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());

    return this.http.get<any>(`${this.apiBaseUrl}/leaderboards/grades`, { headers, params: httpParams }).pipe(timeout(15000));
  }

  getGradeLeaderboard(gradeId: number, params: { period?: string; metric?: string; page?: number; limit?: number } = {}): Observable<any> {
    const headers = getAdminHeaders();

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.metric) httpParams = httpParams.set('metric', params.metric);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());

    return this.http.get<any>(`${this.apiBaseUrl}/leaderboards/grades/${gradeId}`, { headers, params: httpParams }).pipe(timeout(15000));
  }

  getGradeSubjectLeaderboards(gradeId: number, params: { period?: string; metric?: string; page?: number; limit?: number } = {}): Observable<any> {
    const headers = getAdminHeaders();

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.metric) httpParams = httpParams.set('metric', params.metric);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());

    return this.http.get<any>(`${this.apiBaseUrl}/leaderboards/grades/${gradeId}/subjects`, { headers, params: httpParams }).pipe(timeout(15000));
  }

  getGradeSubjectLeaderboard(gradeId: number, subjectId: number, params: { period?: string; metric?: string; page?: number; limit?: number } = {}): Observable<any> {
    const headers = getAdminHeaders();

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.metric) httpParams = httpParams.set('metric', params.metric);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());

    return this.http.get<any>(`${this.apiBaseUrl}/leaderboards/grades/${gradeId}/${subjectId}`, { headers, params: httpParams }).pipe(timeout(15000));
  }

  getGrades(): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.get<any>(`${this.apiBaseUrl}/grades`, { headers }).pipe(timeout(15000));
  }

  getSubjects(): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.get<any>(`${this.apiBaseUrl}/subjects`, { headers }).pipe(timeout(15000));
  }

  getAdminInfo(): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.get<any>(`${this.apiBaseUrl}/admin/me`, { headers }).pipe(timeout(15000));
  }

  updateAdmin(data: { email?: string; name?: string; currentPassword?: string; newPassword?: string }): Observable<any> {
    const headers = getAdminHeaders();

    return this.http.put<any>(`${this.apiBaseUrl}/admin/me`, data, { headers }).pipe(timeout(15000));
  }
}
