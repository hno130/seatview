import { http, USE_MOCK } from './http';
import * as mock from './mock';

/** POST /api/auth/login → { accessToken, member } */
export const login = USE_MOCK ? mock.login : (payload) => http.post('/auth/login', payload);

/** POST /api/auth/signup → { accessToken, member } */
export const signup = USE_MOCK ? mock.signup : (payload) => http.post('/auth/signup', payload);
