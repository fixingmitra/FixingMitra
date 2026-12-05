import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Badge, Button, Card, Col, Empty, Form, Input, Layout, Modal, Popconfirm, Row, Select, Skeleton, Space, Statistic, Table, Tag, Typography, message } from 'antd';
import { AppstoreOutlined, BellOutlined, CheckOutlined, ClockCircleOutlined, DashboardOutlined, EyeOutlined, FileSearchOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined, MessageOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, ShopOutlined, StarOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons';

const { Sider, Header, Content } = Layout;
const { Title, Text } = Typography;
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const NAV = [
  { key: 'overview', label: 'Overview', icon: <DashboardOutlined /> },
  { key: 'vendors', label: 'Vendors', icon: <ShopOutlined /> },
  { key: 'users', label: 'Customers', icon: <TeamOutlined /> },
  { key: 'reviews', label: 'Reviews', icon: <MessageOutlined /> },
  { key: 'categories', label: 'Categories', icon: <AppstoreOutlined /> },
];
const titles = { overview: ['Good morning, Admin', 'Here’s what’s happening across FixingMitra today.'], vendors: ['Vendor management', 'Review applications and manage verified businesses.'], users: ['Customer directory', 'Browse accounts and keep an eye on platform activity.'], reviews: ['Reviews & feedback', 'Monitor customer feedback across the marketplace.'], categories: ['Service categories', 'Organize the services customers can discover.'] };

async function request(path, key, options = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), 'x-admin-api-key': key, ...options.headers } });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok || result?.success === false) throw new Error(result?.error?.message || `Request failed (${response.status})`);
  return result?.data ?? result;
}
const fmt = (n) => new Intl.NumberFormat('en-IN').format(n || 0);
const date = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'FM';

function App() {
  const [key, setKey] = useState('');
  const [authKey, setAuthKey] = useState('');
  const [page, setPage] = useState('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [data, setData] = useState({});
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryForm] = Form.useForm();
  const [toast, context] = message.useMessage();

  const load = useCallback(async (section = page, activeKey = key) => {
    if (!activeKey) return;
    setLoading(true); setError('');
    try {
      if (section === 'overview') {
        const result = await request('/admin/dashboard', activeKey);
        setStats(result);
        setData((old) => ({ ...old, recentVendors: result.recentVendors || [] }));
      } else {
        const params = new URLSearchParams({ page: '1', limit: '100' });
        if (query.trim()) params.set('search', query.trim());
        if (section === 'vendors' && filter !== 'all') params.set('status', filter);
        if (section === 'reviews' && filter !== 'all') params.set('visible', filter);
        const result = await request(`/admin/${section}?${params}`, activeKey);
        setData((old) => ({ ...old, [section]: result[section] || result.items || [] }));
      }
    } catch (e) { setError(e.message); if (/admin access|key is invalid/i.test(e.message)) setKey(''); }
    finally { setLoading(false); }
  }, [key, page, query, filter]);

  const login = async (values) => {
    setKey(values.key); setAuthKey(values.key); await load('overview', values.key);
  };
  useEffect(() => { if (key) load(page, key); }, [page, key]);
  useEffect(() => { if (!key) return; const id = setTimeout(() => load(page, key), 250); return () => clearTimeout(id); }, [query, filter]);

  const act = async (path, method, body, done) => {
    try { await request(path, key, { method, body: body ? JSON.stringify(body) : undefined }); toast.success(done); await load(page); await load('overview'); }
    catch (e) { toast.error(e.message); }
  };
  const logout = () => { setKey(''); setAuthKey(''); setStats(null); setData({}); setPage('overview'); setQuery(''); setFilter('all'); };

  const columns = useMemo(() => {
    if (page === 'vendors') return [
      { title: 'BUSINESS', dataIndex: 'businessName', key: 'business', render: (_, r) => <div className="person-cell"><Avatar className="person-avatar" style={{ background: '#eaf1ff', color: '#315ec9' }}>{initials(r.businessName)}</Avatar><div><b>{r.businessName}</b><small>{r.fullName} · {r.mainCategory || 'Uncategorized'}</small></div></div> },
      { title: 'LOCATION', key: 'location', responsive: ['md'], render: (_, r) => <span>{[r.city, r.state].filter(Boolean).join(', ') || '—'}</span> },
      { title: 'APPLIED', dataIndex: 'createdAt', key: 'date', responsive: ['lg'], render: date },
      { title: 'STATUS', dataIndex: 'verificationStatus', key: 'status', render: (v) => <Tag className={`status-tag ${v || 'pending'}`}>{v || 'pending'}</Tag> },
      { title: '', key: 'action', render: (_, r) => r.verificationStatus === 'pending' ? <Space><Button size="small" type="primary" onClick={() => act(`/admin/vendors/${r._id}/verify`, 'PATCH', { status: 'approved' }, 'Vendor approved')}>Approve</Button><Button size="small" danger onClick={() => act(`/admin/vendors/${r._id}/verify`, 'PATCH', { status: 'rejected' }, 'Application rejected')}>Decline</Button></Space> : <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => Modal.info({ title: r.businessName, content: <div className="detail-list"><p><b>Owner</b> {r.fullName}</p><p><b>Phone</b> {r.mobileNumber}</p><p><b>Email</b> {r.email || '—'}</p><p><b>Category</b> {r.mainCategory}</p><p><b>Description</b> {r.businessDescription || '—'}</p><p><b>Address</b> {[r.address, r.area, r.city, r.state, r.pinCode].filter(Boolean).join(', ')}</p></div>, width: 520 })}>View</Button> },
    ];
    if (page === 'users') return [
      { title: 'CUSTOMER', key: 'person', render: (_, r) => <div className="person-cell"><Avatar className="person-avatar" style={{ background: '#e9f6ef', color: '#248457' }}>{initials(r.name || r.phone)}</Avatar><div><b>{r.name || 'New customer'}</b><small>{r.email || 'No email added'}</small></div></div> },
      { title: 'PHONE', dataIndex: 'phone', key: 'phone' },
      { title: 'ROLE', dataIndex: 'role', key: 'role', responsive: ['md'], render: v => <Tag>{v || 'customer'}</Tag> },
      { title: 'JOINED', dataIndex: 'createdAt', key: 'date', responsive: ['lg'], render: date },
      { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag className={`status-tag ${v === false ? 'rejected' : 'approved'}`}>{v === false ? 'inactive' : 'active'}</Tag> },
    ];
    if (page === 'reviews') return [
      { title: 'CUSTOMER', key: 'customer', render: (_, r) => <div className="person-cell"><Avatar className="person-avatar" style={{ background: '#fff3db', color: '#ae7112' }}>{initials(r.customer?.name || r.customer?.phone)}</Avatar><div><b>{r.customer?.name || r.customer?.phone || 'Customer'}</b><small>{r.vendor?.businessName || 'Business'}</small></div></div> },
      { title: 'RATING', dataIndex: 'rating', key: 'rating', render: v => <span className="rating"><StarOutlined /> {v?.toFixed?.(1) || v}</span> },
      { title: 'COMMENT', dataIndex: 'comment', key: 'comment', ellipsis: true, responsive: ['md'], render: v => v || <Text type="secondary">No comment</Text> },
      { title: 'DATE', dataIndex: 'createdAt', key: 'date', responsive: ['lg'], render: date },
      { title: 'VISIBILITY', dataIndex: 'isVisible', key: 'visible', render: v => <Tag className={`status-tag ${v === false ? 'rejected' : 'approved'}`}>{v === false ? 'hidden' : 'visible'}</Tag> },
      { title: '', key: 'action', render: (_, r) => <Popconfirm title={`${r.isVisible === false ? 'Show' : 'Hide'} this review?`} onConfirm={() => act(`/admin/reviews/${r._id}`, 'PATCH', { isVisible: r.isVisible === false }, 'Review visibility updated')}><Button size="small" type="text" icon={<EyeOutlined />}>{r.isVisible === false ? 'Show' : 'Hide'}</Button></Popconfirm> },
    ];
    return [
      { title: 'CATEGORY', key: 'category', render: (_, r) => <div className="person-cell"><Avatar className="person-avatar" style={{ background: '#f0ecff', color: '#6952bd' }}>{r.name?.slice(0, 1)?.toUpperCase()}</Avatar><div><b>{r.name}</b><small>{r.groupName || 'General'} · {r.categoryType}</small></div></div> },
      { title: 'SLUG', dataIndex: 'slug', key: 'slug', responsive: ['md'] },
      { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag className={`status-tag ${v === false ? 'rejected' : 'approved'}`}>{v === false ? 'inactive' : 'active'}</Tag> },
      { title: '', key: 'action', render: (_, r) => <Button size="small" onClick={() => act(`/admin/categories/${r._id}`, 'PATCH', { isActive: r.isActive === false }, 'Category updated')}>{r.isActive === false ? 'Activate' : 'Deactivate'}</Button> },
    ];
  }, [page, key]);

  if (!key) return <div className="login-screen">{context}<div className="login-card"><div className="brand-mark">FM</div><Tag color="blue" bordered={false}>ADMIN WORKSPACE</Tag><Title level={2}>Welcome back</Title><Text type="secondary">Sign in to manage your FixingMitra marketplace.</Text>{error && <Alert className="login-error" type="error" showIcon message={error} />}
    <Form layout="vertical" onFinish={login} initialValues={{ key: authKey }}><Form.Item name="key" label="Admin API key" rules={[{ required: true, message: 'Enter the key configured on your server.' }]}><Input.Password size="large" placeholder="Enter your admin key" autoComplete="current-password" /></Form.Item><Button type="primary" htmlType="submit" size="large" block loading={loading}>Continue to dashboard</Button></Form><div className="login-hint"><span className="connection-dot" /> Your key is held in this browser session only</div></div></div>;

  const current = titles[page];
  const items = data[page] || [];
  return <Layout className="admin-layout">{context}<Sider className={`admin-sider ${mobileNav ? 'mobile-open' : ''}`} width={248} collapsed={collapsed} collapsedWidth={76} trigger={null}>
    <div className="brand"><div className="brand-mark">FM</div>{!collapsed && <div className="brand-name"><b>FixingMitra</b><small>ADMIN CONSOLE</small></div>}<Button type="text" className="sidebar-toggle" aria-label="Toggle sidebar" icon={mobileNav ? <MenuFoldOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => { if (window.innerWidth < 768) setMobileNav(false); else setCollapsed(!collapsed); }} /></div>
    {!collapsed && <div className="nav-caption">WORKSPACE</div>}
    <nav className="nav-list">{NAV.map(item => <button className={`nav-link ${page === item.key ? 'active' : ''}`} key={item.key} title={collapsed ? item.label : ''} onClick={() => { setPage(item.key); setMobileNav(false); setQuery(''); setFilter('all'); }}><span className="nav-icon">{item.icon}</span>{!collapsed && <span>{item.label}</span>}{item.key === 'vendors' && stats?.pendingVendors > 0 && !collapsed && <Badge count={stats.pendingVendors} size="small" />}</button>)}</nav>
    <div className="sidebar-bottom"><div className="sidebar-help"><span className="connection-dot" />{!collapsed && <span><b>System operational</b><small>All services online</small></span>}</div><button className="logout-button" onClick={logout} title="Sign out"><LogoutOutlined />{!collapsed && <span>Sign out</span>}</button></div>
    </Sider><Layout className="admin-main"><Header className="topbar"><Space size={14}><Button className="mobile-menu" type="text" icon={<MenuFoldOutlined />} onClick={() => setMobileNav(!mobileNav)} /><span className="breadcrumb">Workspace <span>/</span> <b>{NAV.find(n => n.key === page)?.label}</b></span></Space><Space size={14}><span className="top-date">{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span><Button shape="circle" icon={<BellOutlined />} className="bell-btn" /><Avatar className="admin-avatar">AD</Avatar></Space></Header>
    <Content className="main-content"><div className="page-heading"><div><Text className="eyebrow">{page === 'overview' ? 'PLATFORM OVERVIEW' : 'MANAGE YOUR PLATFORM'}</Text><Title level={2}>{current[0]}</Title><Text type="secondary">{current[1]}</Text></div><Space><Button icon={<ReloadOutlined />} onClick={() => load(page)}>Refresh</Button>{page === 'categories' && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCategoryOpen(true)}>Add category</Button>}</Space></div>
      {error && <Alert className="content-error" type="error" showIcon message={error} action={<Button size="small" onClick={() => load(page)}>Retry</Button>} />}
      {page === 'overview' ? <Overview stats={stats} loading={loading} vendors={data.recentVendors || []} onNavigate={setPage} onApprove={id => act(`/admin/vendors/${id}/verify`, 'PATCH', { status: 'approved' }, 'Vendor approved')} /> : <Card className="table-card" bordered={false}>
        <div className="table-toolbar"><div><b>{page === 'vendors' ? 'All vendors' : page === 'users' ? 'All customers' : page === 'reviews' ? 'All reviews' : 'All categories'}</b><Text type="secondary">{items.length} records</Text></div><Space wrap><Input allowClear prefix={<SearchOutlined />} placeholder={`Search ${page}...`} value={query} onChange={e => setQuery(e.target.value)} className="search-input" />{page === 'vendors' && <Select value={filter} onChange={setFilter} className="filter-select" options={[{ value: 'all', label: 'All statuses' }, ...['pending', 'approved', 'rejected'].map(x => ({ value: x, label: x[0].toUpperCase() + x.slice(1) }))]} />}{page === 'reviews' && <Select value={filter} onChange={setFilter} className="filter-select" options={[{ value: 'all', label: 'All reviews' }, { value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }]} />}</Space></div>
        <Table rowKey="_id" columns={columns} dataSource={items} loading={loading} scroll={{ x: 700 }} pagination={{ pageSize: 8, showSizeChanger: false, showTotal: total => `${total} total` }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No records found" /> }} />
      </Card>}
      <div className="page-foot"><span>© {new Date().getFullYear()} FixingMitra</span><span>Marketplace administration</span></div>
    </Content></Layout>
    <Modal title="Add a category" open={categoryOpen} onCancel={() => setCategoryOpen(false)} onOk={() => categoryForm.submit()} okText="Create category" destroyOnClose>
      <Form form={categoryForm} layout="vertical" onFinish={async values => { try { await request('/admin/categories', key, { method: 'POST', body: JSON.stringify(values) }); toast.success('Category created'); setCategoryOpen(false); categoryForm.resetFields(); load('categories'); } catch(e) { toast.error(e.message); } }}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="e.g. Home cleaning" /></Form.Item><Form.Item name="groupName" label="Group"><Input placeholder="e.g. Home services" /></Form.Item><Form.Item name="categoryType" label="Type" rules={[{ required: true }]}><Select options={[{ value: 'service', label: 'Service' }, { value: 'shop', label: 'Shop' }]} /></Form.Item><Form.Item name="icon" label="Icon name (optional)"><Input placeholder="home" /></Form.Item></Form>
    </Modal>{mobileNav && <button className="nav-overlay" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}</Layout>;
}

function Overview({ stats, loading, vendors, onNavigate, onApprove }) {
  const numbers = [
    { label: 'Total customers', value: stats?.totalCustomers, icon: <TeamOutlined />, tone: 'blue', foot: `${fmt(stats?.newCustomersThisMonth)} joined this month` },
    { label: 'Registered vendors', value: stats?.totalVendors, icon: <ShopOutlined />, tone: 'purple', foot: `${fmt(stats?.verifiedVendors)} verified businesses` },
    { label: 'Pending approvals', value: stats?.pendingVendors, icon: <ClockCircleOutlined />, tone: 'amber', foot: 'Applications need review', action: () => onNavigate('vendors') },
    { label: 'Customer reviews', value: stats?.totalReviews, icon: <StarOutlined />, tone: 'green', foot: `${fmt(stats?.visibleReviews)} currently visible` },
  ];
  const max = Math.max(1, ...(stats?.monthlySignups || []).map(x => x.total));
  return <><Row gutter={[16, 16]} className="stats-grid">{numbers.map(n => <Col xs={24} sm={12} xl={6} key={n.label}><Card className={`stat-card ${n.tone}`} bordered={false} loading={loading && !stats}><div className="stat-top"><span>{n.label}</span><span className="stat-icon">{n.icon}</span></div><Statistic value={n.value || 0} formatter={v => fmt(Number(v))} /><div className="stat-foot">{n.action ? <button onClick={n.action}>{n.foot} →</button> : n.foot}</div></Card></Col>)}</Row>
    <Row gutter={[16, 16]} className="overview-grid"><Col xs={24} xl={15}><Card className="panel-card" bordered={false} title={<div className="card-title"><div><b>Platform growth</b><small>New customers over the last 6 months</small></div><Tag bordered={false}>Last 6 months</Tag></div>}><div className="chart">{(stats?.monthlySignups || []).map(m => <div className="chart-col" key={m.month}><span className="chart-value">{m.total}</span><div className="chart-bar-wrap"><div className="chart-bar" style={{ height: `${Math.max(7, (m.total / max) * 100)}%` }} /></div><small>{m.label}</small></div>)}{!stats && <Skeleton active />}</div></Card></Col>
      <Col xs={24} xl={9}><Card className="panel-card quick-card" bordered={false} title={<div className="card-title"><div><b>Quick actions</b><small>Jump into the things that need attention</small></div></div>}><button className="quick-action" onClick={() => onNavigate('vendors')}><span className="quick-icon amber"><ClockCircleOutlined /></span><span><b>Review pending vendors</b><small>{fmt(stats?.pendingVendors)} applications waiting</small></span><span className="quick-arrow">→</span></button><button className="quick-action" onClick={() => onNavigate('users')}><span className="quick-icon blue"><UserOutlined /></span><span><b>Browse customers</b><small>{fmt(stats?.totalCustomers)} accounts registered</small></span><span className="quick-arrow">→</span></button><button className="quick-action" onClick={() => onNavigate('categories')}><span className="quick-icon purple"><AppstoreOutlined /></span><span><b>Manage categories</b><small>{fmt(stats?.totalCategories)} service categories</small></span><span className="quick-arrow">→</span></button></Card></Col></Row>
    <Card className="table-card recent-card" bordered={false}><div className="recent-heading"><div><b>Recent vendor applications</b><small>Latest businesses to join the marketplace</small></div><Button type="link" onClick={() => onNavigate('vendors')}>View all vendors →</Button></div><Table rowKey="_id" dataSource={vendors} pagination={false} loading={loading} scroll={{ x: 650 }} columns={[{ title: 'BUSINESS', key: 'business', render: (_, r) => <div className="person-cell"><Avatar className="person-avatar" style={{ background: '#eaf1ff', color: '#315ec9' }}>{initials(r.businessName)}</Avatar><div><b>{r.businessName}</b><small>{r.fullName} · {r.mainCategory || 'Uncategorized'}</small></div></div> }, { title: 'LOCATION', key: 'city', responsive: ['md'], render: (_, r) => [r.city, r.state].filter(Boolean).join(', ') || '—' }, { title: 'APPLIED', dataIndex: 'createdAt', key: 'date', responsive: ['lg'], render: date }, { title: 'STATUS', dataIndex: 'verificationStatus', key: 'status', render: v => <Tag className={`status-tag ${v || 'pending'}`}>{v || 'pending'}</Tag> }, { title: '', key: 'action', render: (_, r) => r.verificationStatus === 'pending' ? <Button type="link" onClick={() => onApprove(r._id)}>Review →</Button> : null }]} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No vendor applications yet" /> }} /></Card>
  </>;
}

export default App;
