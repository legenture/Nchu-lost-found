import { defineStore } from 'pinia';
import { api, get, patch } from '../lib/api';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: null,
    stats: null,
    ready: false
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    isAdmin: (state) => !!state.user && state.user.role === 'admin',
    unreadMessages: (state) => (state.stats ? state.stats.unread_messages || 0 : 0)
  },
  actions: {
    setAuth(token, user) {
      this.token = token;
      this.user = user;
      this.ready = true;
      localStorage.setItem('token', token);
    },
    async fetchMe() {
      if (!this.token) {
        this.ready = true;
        return null;
      }
      try {
        const data = await api('/auth/me');
        this.user = data.user;
        this.stats = data.stats || null;
      } catch {
        this.logout();
      } finally {
        this.ready = true;
      }
      return this.user;
    },
    async refreshUnread() {
      if (!this.token) return;
      try {
        const c = await get('/messages/unread-count');
        if (this.stats) this.stats.unread_messages = c.count;
      } catch {}
    },
    async updateProfile(payload) {
      const { user } = await patch('/auth/me', payload);
      this.user = user;
      return user;
    },
    logout() {
      this.token = '';
      this.user = null;
      this.stats = null;
      localStorage.removeItem('token');
    }
  }
});
