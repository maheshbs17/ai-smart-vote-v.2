import { create } from "zustand";
import type { UserProfile } from "../types";

interface AuthState {
  user: UserProfile | null;
  isInitialized: boolean;
  sessionExpired: boolean;
  profileRegistrationPending: boolean;
  setUser: (user: UserProfile | null) => void;
  setDemoUser: (user: UserProfile) => void;
  setInitialized: (initialized: boolean) => void;
  setProfileRegistrationPending: (pending: boolean) => void;
  setSessionExpired: (expired: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isInitialized: false,
  sessionExpired: false,
  profileRegistrationPending: false,
  setUser: (user) => {
    set({
      user,
      sessionExpired: false,
      profileRegistrationPending: false,
    });
  },
  setDemoUser: (user) => {
    set({
      user,
      sessionExpired: false,
      profileRegistrationPending: false,
    });
  },
  setInitialized: (isInitialized) => set({ isInitialized }),
  setProfileRegistrationPending: (profileRegistrationPending) =>
    set({ profileRegistrationPending }),
  setSessionExpired: (sessionExpired) =>
    set({
      sessionExpired,
      user: null,
      profileRegistrationPending: false,
    }),
  clearAuth: () => {
    set({
      user: null,
      sessionExpired: false,
      profileRegistrationPending: false,
    });
  },
}));
