import axios from 'axios';
import { local } from '@/utils/storage';

/** 모든 API가 고정 응답으로 돌아가는지 (npm run dev:mock) */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const TOKEN_KEY = 'vvs.accessToken';

/** 백엔드 오류 형식 { code, message, seatCodes? }을 담는 오류 */
export class ApiError extends Error {
  constructor({ status = 0, code = 'NETWORK_ERROR', message = '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', seatCodes = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.seatCodes = seatCodes;
  }
}

export const tokenStorage = {
  get: () => local.get(TOKEN_KEY),
  set: (token) => local.set(TOKEN_KEY, token),
  clear: () => local.remove(TOKEN_KEY),
};

let unauthorizedHandler = () => {};
/** 401을 받았을 때 할 일(로그인 화면으로 보내기)을 앱이 등록한다. */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}
export function notifyUnauthorized() {
  unauthorizedHandler();
}

export const http = axios.create({ baseURL: '/api', timeout: 15000 });

// 토큰은 Authorization: Bearer 헤더로 보낸다 (백엔드 JWTAuthenticationFilter).
http.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const { response } = error;
    if (!response) return Promise.reject(new ApiError());
    const body = response.data ?? {};
    const apiError = new ApiError({
      status: response.status,
      code: body.code ?? 'INTERNAL_ERROR',
      message: body.message ?? '요청을 처리하지 못했어요.',
      seatCodes: body.seatCodes ?? null,
    });
    // 로그인 실패(LOGIN_FAILED)도 401이라, 로그인이 필요한 경우만 로그인 화면으로 보낸다.
    if (apiError.status === 401 && apiError.code !== 'LOGIN_FAILED') notifyUnauthorized();
    return Promise.reject(apiError);
  },
);
