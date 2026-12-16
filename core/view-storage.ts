export type WritingViewStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;
export const writingViewStorage: WritingViewStorage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
};
