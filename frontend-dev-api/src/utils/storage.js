// 저장소가 막힌 환경(사생활 보호 모드, 샌드박스 프레임)에서도 화면이 동작하게 감싼다.
// 저장소를 못 쓰면 메모리에만 두므로, 그때는 새로 고침하면 값이 사라진다.
function wrap(getStore) {
  const memory = new Map();
  return {
    get(key) {
      try {
        return getStore().getItem(key);
      } catch {
        return memory.get(key) ?? null;
      }
    },
    set(key, value) {
      try {
        getStore().setItem(key, value);
      } catch {
        memory.set(key, value);
      }
    },
    remove(key) {
      try {
        getStore().removeItem(key);
      } catch {
        memory.delete(key);
      }
    },
  };
}

export const local = wrap(() => window.localStorage);
export const session = wrap(() => window.sessionStorage);
