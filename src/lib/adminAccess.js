export const isSiteManager = (profile) => profile?.role === 'admin' && !profile.suspended;
