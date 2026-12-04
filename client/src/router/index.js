import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const routes = [
  { path: '/login', name: 'login', component: () => import('../views/Login.vue'), meta: { public: true } },
  { path: '/register', name: 'register', component: () => import('../views/Register.vue'), meta: { public: true } },
  { path: '/', name: 'home', component: () => import('../views/Home.vue') },
  { path: '/type/:type', name: 'type', component: () => import('../views/TypePage.vue') },
  { path: '/publish', name: 'publish', component: () => import('../views/Publish.vue') },
  { path: '/mine', name: 'mine', component: () => import('../views/Mine.vue') },
  { path: '/mine/posts', name: 'mine-posts', component: () => import('../views/MinePosts.vue') },
  { path: '/mine/profile', name: 'mine-profile', component: () => import('../views/MineProfile.vue') },
  { path: '/mine/messages', name: 'messages', component: () => import('../views/Messages.vue') },
  { path: '/mine/password', name: 'password', component: () => import('../views/Password.vue') },
  { path: '/mine/favorites', name: 'favorites', component: () => import('../views/Favorites.vue') },
  { path: '/item/:id', name: 'item', component: () => import('../views/ItemDetail.vue') },
  { path: '/chat/:id', name: 'chat', component: () => import('../views/Chat.vue') },
  { path: '/admin', name: 'admin', component: () => import('../views/Admin.vue'), meta: { admin: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.public) {
    if (auth.token && !auth.user) await auth.fetchMe();
    if (auth.token && auth.user) return auth.isAdmin ? '/admin' : '/';
    return true;
  }

  if (!auth.token) {
    return { path: '/login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } };
  }

  if (!auth.user) await auth.fetchMe();
  if (!auth.token) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (auth.isAdmin && !to.meta.admin) return '/admin';
  if (!auth.isAdmin && to.meta.admin) return '/';
  return true;
});

export default router;
