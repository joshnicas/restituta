import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from './data';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) } });
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AuthService]
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should login and store the token response', () => {
    service.login({ email: 'admin@example.com', password: 'secret' }).subscribe((response) => {
      expect(response.token).toBe('abc123');
    });

    const req = httpMock.expectOne('http://localhost:8000/admin/login');
    expect(req.request.method).toBe('POST');
    req.flush({ token: 'abc123', message: 'Login successful' });
  });

  it('should report the user as logged in when a token exists', () => {
    localStorage.setItem('token', 'abc123');
    expect(service.isLoggedIn()).toBe(true);
  });

  it('loads a user detail through the admin-authenticated endpoint', () => {
    service.getUserById(42).subscribe((response) => {
      expect(response.user.userID).toBe('player-42');
    });

    const req = httpMock.expectOne('http://localhost:8000/admin/users/42');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, user: { id: '42', userID: 'player-42' } });
  });
});
