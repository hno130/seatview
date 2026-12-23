import { http, USE_MOCK } from './http';
import * as mock from './mock';

/*
 * 내 정보. 회원 번호는 서버가 토큰에서 꺼내므로 보내지 않는다.
 * 회원 응답(MemberResponse): { memberId, email, name }
 */

/** GET /api/members/me : 내 정보 */
export const fetchMe = USE_MOCK ? mock.fetchMe : () => http.get('/members/me');

/**
 * PATCH /api/members/me : 이름, 비밀번호 중 보낸 것만 바꾼다. 바뀐 회원 정보를 돌려준다.
 * { name? } 또는 { currentPassword, newPassword }. 현재 비밀번호가 틀리면 401 LOGIN_FAILED.
 */
export const updateMe = USE_MOCK ? mock.updateMe : (payload) => http.patch('/members/me', payload);

/**
 * DELETE /api/members/me : 회원 탈퇴 (204). 본인 확인용 비밀번호를 본문으로 보낸다.
 * 비밀번호가 틀리면 401 LOGIN_FAILED, 결제 대기 중이거나 아직 시작하지 않은 공연의 예매가 있으면 409 ACTIVE_RESERVATION_EXISTS.
 */
export const withdrawMe = USE_MOCK ? mock.withdrawMe : (password) => http.delete('/members/me', { data: { password } });
