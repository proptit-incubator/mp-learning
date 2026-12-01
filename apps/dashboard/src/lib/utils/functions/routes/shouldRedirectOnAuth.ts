const AUTH_ENTRY_ROUTE = /^\/(login|signup|onboarding)(\/|$)/;

export default (path: string): boolean => {
  return AUTH_ENTRY_ROUTE.test(path) || path === '/';
};
