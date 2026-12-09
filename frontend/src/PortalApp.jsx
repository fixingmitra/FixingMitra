import { Suspense, lazy, useEffect, useState } from 'react';
import { Button, Layout, Space, Typography } from 'antd';
import { AppstoreOutlined, ShopOutlined, UserOutlined } from '@ant-design/icons';
import './portal.css';

const AdminPortal = lazy(() => import('./AdminPortal.jsx'));
const UserPortal = lazy(() => import('./UserPortal.jsx'));

const { Header, Content } = Layout;
const { Text } = Typography;
const routes = [
  { path: '/admin', label: 'Admin', icon: <AppstoreOutlined /> },
  { path: '/user', label: 'User', icon: <UserOutlined /> },
  { path: '/vendor', label: 'Vendor / Business', icon: <ShopOutlined /> }
];

function normalizePath(path) {
  if (path.startsWith('/business')) return '/vendor';
  if (path.startsWith('/user')) return '/user';
  if (path.startsWith('/vendor')) return '/vendor';
  return '/admin';
}

export default function PortalApp() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const navigate = (next) => {
    const target = normalizePath(next);
    if (window.location.pathname !== target) window.history.pushState({}, '', target);
    setPath(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  useEffect(() => {
    if (window.location.pathname === '/') window.history.replaceState({}, '', '/admin');
    const update = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  return <Layout className="portal-app">
    <Header className="portal-topbar"><button className="portal-brand" onClick={() => navigate('/admin')}><span className="portal-brand-mark">FM</span><span><b>FixingMitra</b><small>API WORKSPACE</small></span></button><div className="portal-description"><Text type="secondary">Test each experience against your connected API</Text></div><nav className="portal-routes" aria-label="Select an app view">{routes.map((route) => <Button key={route.path} type={path === route.path ? 'primary' : 'default'} icon={route.icon} onClick={() => navigate(route.path)}>{route.label}</Button>)}</nav></Header>
    <Content className="portal-content"><Suspense fallback={<div className="portal-loading">Loading workspace…</div>}>{path === '/admin' ? <AdminPortal onNavigate={navigate} /> : <UserPortal key={path} mode={path === '/user' ? 'user' : 'vendor'} onNavigate={navigate} />}</Suspense></Content>
  </Layout>;
}
