import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Notifications } from './notifications';

describe('Notifications automatic rules', () => {
  let fixture: ComponentFixture<Notifications>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Notifications, HttpClientTestingModule] }).compileComponents();
    fixture = TestBed.createComponent(Notifications);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.match((request) => request.url.endsWith('/admin/notifications')).forEach((request) => request.flush({ notifications: [] }));
    http.match((request) => request.url.endsWith('/grades')).forEach((request) => request.flush({ grades: [] }));
    http.match((request) => request.url.endsWith('/schools/regions')).forEach((request) => request.flush({ regions: [] }));
    http.match((request) => request.url.endsWith('/admin/automatic-notifications/rules')).forEach((request) => request.flush({ rules: [
      { category: 'INCOMPLETE_REGISTRATION', enabled: false, title: 'Finish setup', body: '{missingInfo}', triggerMinutes: [30, 1440], maxReminders: 2, repeatEveryMinutes: null },
      { category: 'INACTIVE_LEARNER', enabled: true, title: 'Come back', body: 'Learn', triggerMinutes: [4320, 10080], maxReminders: 2, repeatEveryMinutes: null },
      { category: 'SUBSCRIPTION_EXPIRY', enabled: false, title: 'Expiry', body: '{expiryMessage}', triggerMinutes: [10080, 1440, 0], maxReminders: 3, repeatEveryMinutes: null },
    ] }));
    http.match((request) => request.url.endsWith('/admin/automatic-notifications/history')).forEach((request) => request.flush({ history: [] }));
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('shows the three automatic categories and their enabled state', () => {
    const automaticTab = fixture.nativeElement.querySelectorAll('.main-tabs button')[1] as HTMLButtonElement;
    automaticTab.click();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Incomplete registration');
    expect(text).toContain('Inactive learner');
    expect(text).toContain('Subscription expiry');
    expect(fixture.componentInstance.automaticRules).toHaveLength(3);
    expect(fixture.componentInstance.automaticRules[1].enabled).toBe(true);
  });
});
