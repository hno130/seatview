// 토스페이먼츠 결제 연동 (SDK v2).
// 흐름: 결제 준비(POST /api/payments) → 토스 결제 → 토스가 성공 주소로 돌려보냄 → 결제 승인(POST /api/payments/confirm)
// 클라이언트 키는 .env.local의 VITE_TOSS_CLIENT_KEY에 넣는다. 백엔드 application-local.yml의 시크릿 키와 같은 세트여야 한다.
// 키가 없으면 토스를 쓰지 않고 예전처럼 모의 결제(POST /api/reservations/{id}/pay)로 끝낸다.

const CLIENT_KEY = (import.meta.env.VITE_TOSS_CLIENT_KEY ?? '').trim();
const SDK_URL = 'https://js.tosspayments.com/v2/standard';

/** 토스 결제를 쓰는지 */
export const tossEnabled = Boolean(CLIENT_KEY);
/** 테스트 키인지(실제로 돈이 나가지 않는다) */
export const tossTestMode = CLIENT_KEY.startsWith('test_');
/**
 * 키 종류에 따라 결제 방식이 갈린다. 다른 방식으로 부르면 토스가 거절한다.
 * - 결제위젯 연동 키(test_gck_, live_gck_): 이 화면 안에 결제 수단 고르는 칸을 그린다 → 'widget'
 * - API 개별 연동 키(test_ck_, live_ck_): 버튼을 누르면 토스 결제창이 뜬다 → 'window'
 */
export const tossMode = /^(test|live)_gck_/.test(CLIENT_KEY) ? 'widget' : 'window';

let sdkPromise = null;
/** 토스 SDK 스크립트를 한 번만 불러온다 */
function loadSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SDK_URL;
      script.onload = () => (window.TossPayments ? resolve(window.TossPayments) : reject(new Error('토스 결제 모듈을 불러오지 못했어요.')));
      script.onerror = () => {
        sdkPromise = null; // 다음에 다시 시도할 수 있게
        script.remove();
        reject(new Error('토스 결제 모듈을 불러오지 못했어요. 네트워크를 확인해 주세요.'));
      };
      document.head.append(script);
    });
  }
  return sdkPromise;
}

async function client() {
  const TossPayments = await loadSdk();
  return { TossPayments, toss: TossPayments(CLIENT_KEY) };
}

/** 토스가 결제 뒤에 돌려보낼 주소. 토스가 paymentKey, orderId, amount(실패면 code, message)를 붙인다 */
function returnUrls(reservationId) {
  const base = `${window.location.origin}/payments`;
  return {
    successUrl: `${base}/success?reservationId=${reservationId}`,
    failUrl: `${base}/fail?reservationId=${reservationId}`,
  };
}

/**
 * 결제위젯을 화면에 그린다(위젯 키일 때만).
 * @returns {Promise<{ request(order): Promise<void>, destroy(): Promise<void> }>}
 */
export async function mountTossWidgets({ amount, methodSelector, agreementSelector }) {
  const { TossPayments, toss } = await client();
  const widgets = toss.widgets({ customerKey: TossPayments.ANONYMOUS });
  await widgets.setAmount({ currency: 'KRW', value: amount });
  const [methods, agreement] = await Promise.all([
    widgets.renderPaymentMethods({ selector: methodSelector, variantKey: 'DEFAULT' }),
    widgets.renderAgreement({ selector: agreementSelector, variantKey: 'AGREEMENT' }),
  ]);
  return {
    /** 결제 요청. 성공하면 토스가 성공 주소로 화면을 옮겨서 이 약속은 끝나지 않는다. 창을 닫거나 실패하면 오류가 난다 */
    async request({ reservationId, orderId, orderName, amount: finalAmount }) {
      await widgets.setAmount({ currency: 'KRW', value: finalAmount });
      await widgets.requestPayment({ orderId, orderName, ...returnUrls(reservationId) });
    },
    async destroy() {
      await Promise.allSettled([methods?.destroy?.(), agreement?.destroy?.()]);
    },
  };
}

/** 토스 결제창을 띄운다(API 개별 연동 키일 때). 카드 결제만 연다 */
export async function openTossWindow({ reservationId, orderId, orderName, amount }) {
  const { TossPayments, toss } = await client();
  const payment = toss.payment({ customerKey: TossPayments.ANONYMOUS });
  await payment.requestPayment({
    method: 'CARD',
    amount: { currency: 'KRW', value: amount },
    orderId,
    orderName,
    ...returnUrls(reservationId),
    card: { useEscrow: false, flowMode: 'DEFAULT', useCardPoint: false, useAppCardOnly: false },
  });
}

/** 사용자가 결제창을 스스로 닫았는지(오류로 알리지 않는다) */
export const isUserCancel = (error) => ['USER_CANCEL', 'PAY_PROCESS_CANCELED'].includes(error?.code);
