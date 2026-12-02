import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Badge, Button, Card, Col, Descriptions, Divider, Drawer, Empty, Form, Input,
  Image, InputNumber, Layout, List, message, Modal, Row, Select, Space, Spin, Statistic, Steps, Switch,
  Table, Tabs, Tag, Tooltip, Typography, Upload
} from 'antd';
import {
  ApiOutlined, CheckCircleOutlined, CompassOutlined, DeleteOutlined, HeartOutlined,
  HomeOutlined, InboxOutlined, LoginOutlined, LogoutOutlined, PhoneOutlined, ReloadOutlined,
  SearchOutlined, ShopOutlined, ThunderboltOutlined, UserOutlined
} from '@ant-design/icons';

const { Header, Content, Sider } = Layout;
const { Title, Text, Paragraph } = Typography;
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const OTP_HELP = 'Development OTP: 123456';
const API_ORIGIN = API.replace(/\/api\/v1\/?$/, '');
const mediaUrl = (url) => url?.startsWith('/') ? `${API_ORIGIN}${url}` : url;

function safeValue(value, key = '') {
  if (/authorization|token|password|otp|admin.?key/i.test(key)) return '[hidden]';
  if (/aadhaar(number)?/i.test(key) && typeof value === 'string') return `XXXX XXXX ${value.slice(-4)}`;
  if (/phone|mobile/i.test(key) && typeof value === 'string') return value.replace(/\d(?=\d{4})/g, '•');
  if (value instanceof File) return `[file: ${value.name}]`;
  if (Array.isArray(value)) return value.map((item) => safeValue(item, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, safeValue(child, childKey)]));
  return value;
}

function logApi(entry) {
  window.dispatchEvent(new CustomEvent('fixingmitra-api-log', { detail: entry }));
}

async function api(path, { token, method = 'GET', body, headers = {} } = {}) {
  const startedAt = Date.now();
  const requestHeaders = { ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) requestHeaders['Content-Type'] = 'application/json';
  const cleanBody = body instanceof FormData
    ? Object.fromEntries([...body.entries()].map(([key, value]) => [key, safeValue(value, key)]))
    : safeValue(body);
  try {
    const response = await fetch(`${API}${path}`, {
      method, headers: requestHeaders,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined
    });
    const result = response.status === 204 ? null : await response.json();
    const entry = { id: crypto.randomUUID(), time: new Date().toISOString(), method, path, status: response.status,
      duration: Date.now() - startedAt, request: cleanBody, response: safeValue(result) };
    logApi(entry);
    if (!response.ok || result?.success === false) {
      const error = new Error(result?.error?.message || `Request failed (${response.status})`);
      error.apiEntry = entry;
      throw error;
    }
    return result?.data ?? result;
  } catch (error) {
    if (!error.apiEntry) logApi({ id: crypto.randomUUID(), time: new Date().toISOString(), method, path, status: 'NETWORK',
      duration: Date.now() - startedAt, request: cleanBody, response: { message: error.message } });
    throw error;
  }
}

function App() {
  const [token, setToken] = useState(localStorage.getItem('fm_access') || '');
  const [role, setRole] = useState(localStorage.getItem('fm_role') || '');
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('home');
  const [busy, setBusy] = useState(false);
  const [apiLogs, setApiLogs] = useState([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [error, setError] = useState('');
  const [messageApi, messageContext] = message.useMessage();

  useEffect(() => {
    const onLog = (event) => setApiLogs((current) => [event.detail, ...current].slice(0, 100));
    window.addEventListener('fixingmitra-api-log', onLog);
    if (token && role) setUser({ role, phone: localStorage.getItem('fm_phone') || '', countryCode: localStorage.getItem('fm_country_code') || '+91' });
    return () => window.removeEventListener('fixingmitra-api-log', onLog);
  }, []);

  const run = useCallback(async (work, successText) => {
    setBusy(true); setError('');
    try {
      const result = await work();
      if (successText) messageApi.success(successText);
      return result;
    } catch (err) {
      setError(err.message || 'Request failed');
      messageApi.error(err.message || 'Request failed');
      throw err;
    } finally { setBusy(false); }
  }, [messageApi]);

  const onLogin = async (values) => {
    await run(() => api('/auth/login', { method: 'POST', body: { phone: values.phone, countryCode: values.countryCode || '+91' } }), 'OTP requested');
    setUser({ phone: values.phone, countryCode: values.countryCode || '+91', step: 'otp' });
  };

  const onVerifyOtp = async (values) => {
    const result = await run(() => api('/auth/verify-otp', { method: 'POST', body: { phone: user.phone, countryCode: user.countryCode, otp: values.otp } }), 'Phone verified');
    localStorage.setItem('fm_access', result.accessToken);
    localStorage.setItem('fm_phone', user.phone);
    localStorage.setItem('fm_country_code', user.countryCode);
    setToken(result.accessToken); setUser(result.user);
    if (result.user.role && result.user.role !== 'user') {
      localStorage.setItem('fm_role', result.user.role); setRole(result.user.role); setPage('home');
    } else {
      setRole(''); localStorage.removeItem('fm_role');
    }
  };

  const selectRole = async (nextRole) => {
    await run(() => api('/auth/role', { token, method: 'PATCH', body: { role: nextRole } }), 'Role selected');
    setRole(nextRole); localStorage.setItem('fm_role', nextRole); setUser((current) => ({ ...current, role: nextRole })); setPage('home');
  };

  const logout = async () => {
    try { if (token) await api('/auth/logout', { token, method: 'POST' }); } catch { /* Clear the local session if it has expired. */ }
    localStorage.removeItem('fm_access'); localStorage.removeItem('fm_role'); localStorage.removeItem('fm_phone'); localStorage.removeItem('fm_country_code');
    setToken(''); setRole(''); setUser(null); setError(''); setPage('home');
  };

  const roleName = role === 'user' ? 'Customer' : role === 'shopOwner' ? 'Shop owner' : 'Service provider';
  const menuItems = useMemo(() => {
    if (!token || !role) return [];
    return role === 'user'
      ? [{ key: 'home', label: 'Discover businesses', icon: <CompassOutlined /> }, { key: 'favorites', label: 'Favorites', icon: <HeartOutlined /> }, { key: 'profile', label: 'My profile', icon: <UserOutlined /> }]
      : [{ key: 'home', label: 'Vendor overview', icon: <HomeOutlined /> }, { key: 'listings', label: 'Listings', icon: <ShopOutlined /> }, { key: 'leads', label: 'Leads', icon: <ThunderboltOutlined /> }];
  }, [token, role]);

  return <Layout className="shell">
    {messageContext}
    {token && role && <Sider className="side-nav" width={236} breakpoint="lg" collapsedWidth="0">
      <div className="side-brand"><Avatar shape="square" size={36} icon={<ShopOutlined />} /><div><b>FixingMitra</b><small>API test studio</small></div></div>
      <div className="side-label">WORKSPACE</div>
      {menuItems.map((item) => <button key={item.key} className={`nav-item ${page === item.key ? 'selected' : ''}`} onClick={() => setPage(item.key)}>{item.icon}<span>{item.label}</span></button>)}
      <div className="side-bottom"><div className="connection-dot" /><div><b>Local API</b><small>Connected target</small></div></div>
    </Sider>}
    <Layout className="main-layout">
      <Header className="app-header">
        <div className="header-context"><span className="header-kicker">FIXINGMITRA / TEST ENVIRONMENT</span><span className="api-url"><span className="connection-dot" />{API}</span></div>
        <Space>
          <Button icon={<ApiOutlined />} onClick={() => setConsoleOpen(true)}>API Console <Badge count={apiLogs.length} size="small" /></Button>
          {token && <><Tag color="blue">{roleName}</Tag><Button icon={<LogoutOutlined />} onClick={logout}>Sign out</Button></>}
        </Space>
      </Header>
      <Content className="content-area">
        {!token ? <LoginPage user={user} busy={busy} onLogin={onLogin} onVerify={onVerifyOtp} onBack={() => setUser(null)} /> :
          !role ? <RolePage busy={busy} onSelect={selectRole} /> : <>
            <div className="page-title-row"><div><Title level={3}>{menuItems.find((item) => item.key === page)?.label || 'Test workspace'}</Title><Text type="secondary">Run real requests against your local backend and inspect each response.</Text></div><Tag color="cyan">{roleName} session</Tag></div>
            {error && <Alert className="page-alert" type="error" showIcon message={error} closable onClose={() => setError('')} />}
            {busy && <div className="busy-line"><Spin size="small" /> Sending request…</div>}
            {role === 'user' && <CustomerWorkspace key={page} page={page} token={token} run={run} />}
            {role !== 'user' && <VendorWorkspace key={page} page={page} role={role} phone={user?.phone} token={token} run={run} />}
          </>}
        <footer className="page-footer"><Text type="secondary">Local testing utility · No orders or payments are processed · API requests are recorded in the console with sensitive values masked.</Text></footer>
      </Content>
    </Layout>
    <Drawer title="API test console" width={760} open={consoleOpen} onClose={() => setConsoleOpen(false)} extra={<Button onClick={() => setApiLogs([])}>Clear history</Button>}>
      <Tabs items={[
        { key: 'history', label: `Request history (${apiLogs.length})`, children: <>
          <Paragraph type="secondary">Requests and responses are captured here. Tokens, admin keys, OTPs, phone numbers and Aadhaar values are masked.</Paragraph>
          <Table size="small" rowKey="id" dataSource={apiLogs} pagination={{ pageSize: 8 }} scroll={{ x: 560 }} expandable={{ expandedRowRender: (record) => <pre className="json-view">{JSON.stringify({ request: record.request, response: record.response }, null, 2)}</pre> }} columns={[
            { title: 'Time', dataIndex: 'time', width: 105, render: (value) => new Date(value).toLocaleTimeString() },
            { title: 'Method', dataIndex: 'method', width: 84, render: (value) => <Tag>{value}</Tag> },
            { title: 'Endpoint', dataIndex: 'path', ellipsis: true },
            { title: 'Status', dataIndex: 'status', width: 72, render: (value) => <Tag color={Number(value) < 400 ? 'green' : 'red'}>{value}</Tag> },
            { title: 'ms', dataIndex: 'duration', width: 55 }
          ]} />
        </> },
        { key: 'try', label: 'Send API request', children: <ApiRequestRunner token={token} run={run} /> }
      ]} />
    </Drawer>
  </Layout>;
}

function LoginPage({ user, busy, onLogin, onVerify, onBack }) {
  const [sending, setSending] = useState(false);
  const resend = async () => {
    setSending(true);
    try { await api('/auth/resend-otp', { method: 'POST', body: { phone: user.phone, countryCode: user.countryCode } }); message.success('OTP requested again'); }
    catch (err) { message.error(err.message); }
    finally { setSending(false); }
  };
  return <div className="auth-page">
    <div className="auth-intro"><Tag color="blue">LOCAL DEVELOPMENT</Tag><Title>Test the FixingMitra API</Title><Paragraph>Sign in with a test number, choose a role, then exercise the customer or vendor flows. Every API call appears in the request console.</Paragraph><div className="feature-points"><span><CheckCircleOutlined /> Development OTP: 123456</span><span><CheckCircleOutlined /> Requests use your local API</span><span><CheckCircleOutlined /> Test data is saved in MongoDB</span></div></div>
    <Card className="auth-card" bordered={false}>
      <div className="auth-card-icon"><LoginOutlined /></div>
      <Title level={4}>{user?.step === 'otp' ? 'Verify your phone' : 'Start a test session'}</Title>
      {user?.step === 'otp' ? <>
        <Paragraph type="secondary">We requested a code for <b>{user.countryCode} {user.phone}</b>.</Paragraph>
        <Alert type="info" showIcon message={OTP_HELP} className="form-alert" />
        <Form layout="vertical" onFinish={onVerify}>
          <Form.Item name="otp" label="One-time password" rules={[{ required: true }, { pattern: /^\d{6}$/, message: 'Enter the six-digit code' }]}><Input size="large" maxLength={6} placeholder="123456" autoComplete="one-time-code" /></Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={busy}>Verify and continue</Button>
        </Form>
        <div className="auth-actions"><Button type="link" onClick={onBack}>Change phone</Button><Button type="link" loading={sending} onClick={resend}>Resend code</Button></div>
      </> : <>
        <Paragraph type="secondary">Use a 10-digit test number. Sign in again with the same number to continue the saved account.</Paragraph>
        <Form layout="vertical" onFinish={onLogin} initialValues={{ countryCode: '+91', phone: '9876543210' }}>
          <Form.Item label="Country code" name="countryCode" rules={[{ required: true }]}><Select size="large" options={[{ value: '+91', label: '🇮🇳 +91 India' }]} /></Form.Item>
          <Form.Item label="Phone number" name="phone" rules={[{ required: true }, { pattern: /^\d{10}$/, message: 'Enter exactly 10 digits' }]}><Input size="large" maxLength={10} placeholder="9876543210" /></Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={busy}>Request OTP</Button>
        </Form>
      </>}
    </Card>
  </div>;
}

function RolePage({ busy, onSelect }) {
  const options = [
    { role: 'user', title: 'Customer', text: 'Find verified businesses, save favorites and create contact leads.', icon: <UserOutlined /> },
    { role: 'serviceProvider', title: 'Service provider', text: 'Register a service business, publish service listings and manage leads.', icon: <ThunderboltOutlined /> },
    { role: 'shopOwner', title: 'Shop owner', text: 'Register a shop, publish products and manage customer contacts.', icon: <ShopOutlined /> }
  ];
  return <div className="role-page"><FlowGuide role="new" active={1} /><Tag color="purple">STEP 2 / ACCOUNT SETUP</Tag><Title level={3}>Choose a role for this account</Title><Paragraph type="secondary">The backend locks the role after selection. Use another phone number to test a different role.</Paragraph>
    <Row gutter={[16, 16]}>{options.map((item) => <Col key={item.role} xs={24} md={8}><Card className="role-card" hoverable onClick={() => !busy && onSelect(item.role)}><Avatar size={44} className="role-icon">{item.icon}</Avatar><Title level={4}>{item.title}</Title><Paragraph type="secondary">{item.text}</Paragraph><Button type="primary" block loading={busy}>Continue as {item.title}</Button></Card></Col>)}</Row>
  </div>;
}

function CustomerWorkspace({ page, token, run }) {
  const [businesses, setBusinesses] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [profile, setProfile] = useState(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [queryForm] = Form.useForm();
  const [profileForm] = Form.useForm();
  const [reviewForm] = Form.useForm();

  const loadBusinesses = async (params = {}) => {
    setSearching(true);
    try {
      const query = new URLSearchParams({ page: '1', limit: '20' });
      if (params.q) query.set('q', params.q);
      if (params.category) query.set('category', params.category);
      const hasLocation = params.latitude !== undefined && params.longitude !== undefined && params.latitude !== null && params.longitude !== null;
      if (hasLocation) {
        query.set('latitude', params.latitude); query.set('longitude', params.longitude); query.set('radius', params.radius || 10);
      }
      const endpoint = params.q ? '/businesses/search' : hasLocation ? '/businesses/nearby' : '/businesses';
      const result = await api(`${endpoint}?${query}`);
      setBusinesses(result.results || result.businesses || []);
    } finally { setSearching(false); }
  };
  const loadFavorites = async () => { const result = await api('/customer/favorites?page=1&limit=100', { token }); setFavorites(result.favorites || []); };
  const loadProfile = async () => { const result = await api('/customer/profile', { token }); setProfile(result); profileForm.setFieldsValue(result); };

  useEffect(() => {
    loadFavorites().catch((err) => message.error(err.message));
    if (page === 'profile') loadProfile().catch((err) => message.error(err.message));
    if (page === 'home') loadBusinesses().catch((err) => message.error(err.message));
  }, [page]);

  const toggleFavorite = async (vendorId) => {
    const exists = favorites.some((favorite) => (favorite._id || favorite.id) === vendorId || favorite.vendor?._id === vendorId);
    if (exists) await run(() => api(`/customer/favorites/${vendorId}`, { token, method: 'DELETE' }), 'Favorite removed');
    else await run(() => api('/customer/favorites', { token, method: 'POST', body: { vendorId } }), 'Favorite saved');
    await loadFavorites();
  };
  const contact = async (vendor, contactType) => {
    const phone = vendor.phoneNumber || vendor.whatsappNumber;
    const whatsappWindow = phone && contactType === 'whatsapp' ? window.open('about:blank', '_blank') : null;
    try {
      await run(() => api('/contact-events', { token, method: 'POST', body: { vendorId: vendor._id || vendor.id, contactType, sourceScreen: 'business_detail', message: 'Test lead from customer UI' } }), 'Contact event and vendor lead created');
      if (phone && contactType === 'call') window.location.href = `tel:${phone}`;
      if (whatsappWindow) whatsappWindow.location.href = `https://wa.me/${phone.replace(/\D/g, '')}`;
    } catch (error) {
      if (whatsappWindow) whatsappWindow.close();
      throw error;
    }
  };
  const openDetails = async (business) => {
    try { const result = await run(() => api(`/businesses/${business._id || business.id}`, { token })); setSelected(result); }
    catch { setSelected(null); }
  };
  const submitReview = async (values) => {
    await run(() => api('/reviews', { token, method: 'POST', body: { vendorId: selected.vendor._id || selected.vendor.id, rating: values.rating, comment: values.comment } }), 'Review submitted');
    reviewForm.resetFields();
  };

  if (page === 'favorites') return <><FlowGuide role="user" active={5} /><Card title={<><HeartOutlined /> Saved businesses</>} extra={<Button icon={<ReloadOutlined />} onClick={() => loadFavorites()}>Refresh</Button>}>
    <BusinessList items={favorites.map((item) => item.vendor || item)} loading={false} onOpen={openDetails} onFavorite={toggleFavorite} onContact={contact} favorites={favorites} />
    <BusinessModal selected={selected} onClose={() => setSelected(null)} onContact={contact} onReview={submitReview} reviewForm={reviewForm} />
  </Card></>;
  if (page === 'profile') return <><FlowGuide role="user" active={5} /><Row gutter={[16, 16]}><Col xs={24} lg={14}><Card title="Customer profile"><Spin spinning={!profile}><Form form={profileForm} layout="vertical" onFinish={(values) => run(() => api('/customer/profile', { token, method: 'PUT', body: values }), 'Profile updated')}><Form.Item name="name" label="Name"><Input /></Form.Item><Form.Item name="email" label="Email"><Input type="email" /></Form.Item><Form.Item label="Phone"><Input value={profile?.phone} disabled /></Form.Item><Button type="primary" htmlType="submit">Save profile</Button></Form></Spin></Card></Col><Col xs={24} lg={10}><Card title="Session details"><Descriptions column={1} size="small"><Descriptions.Item label="Role">Customer</Descriptions.Item><Descriptions.Item label="Created">{profile?.createdAt ? new Date(profile.createdAt).toLocaleString() : '—'}</Descriptions.Item></Descriptions></Card></Col></Row></>;

  return <>
    <FlowGuide role="user" active={5} />
    <Row gutter={[14, 14]} className="metric-row"><Col xs={12} md={6}><MetricCard title="Results on page" value={businesses.length} icon={<CompassOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Saved businesses" value={favorites.length} icon={<HeartOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="API target" value="Local" icon={<ApiOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Search mode" value="Live" icon={<SearchOutlined />} /></Col></Row>
    <Card title="Business discovery" extra={<Button icon={<ReloadOutlined />} onClick={() => loadBusinesses(queryForm.getFieldsValue())}>Refresh</Button>}>
      <Form form={queryForm} layout="vertical" onFinish={(values) => run(() => loadBusinesses(values))}>
        <Row gutter={12} align="bottom">
          <Col xs={24} md={8}><Form.Item name="q" label="Search phrase"><Input allowClear prefix={<SearchOutlined />} placeholder="Electrician, grocery, repair…" /></Form.Item></Col>
          <Col xs={24} md={5}><Form.Item name="category" label="Category filter"><Input allowClear placeholder="Optional" /></Form.Item></Col>
          <Col xs={12} md={3}><Form.Item name="latitude" label="Latitude"><InputNumber className="full-width" placeholder="18.56" /></Form.Item></Col>
          <Col xs={12} md={3}><Form.Item name="longitude" label="Longitude"><InputNumber className="full-width" placeholder="73.77" /></Form.Item></Col>
          <Col xs={12} md={2}><Form.Item name="radius" label="KM"><InputNumber className="full-width" min={1} max={50} placeholder="10" /></Form.Item></Col>
          <Col xs={12} md={3}><Form.Item><Button type="primary" htmlType="submit" icon={<SearchOutlined />} block>Search</Button></Form.Item></Col>
        </Row>
      </Form>
      <Divider />
      <BusinessList items={businesses} loading={searching} onOpen={openDetails} onFavorite={toggleFavorite} onContact={contact} favorites={favorites} />
    </Card>
    <BusinessModal selected={selected} onClose={() => setSelected(null)} onContact={contact} onReview={submitReview} reviewForm={reviewForm} />
  </>;
}

function BusinessList({ items, loading, onOpen, onFavorite, onContact, favorites }) {
  if (!items?.length && !loading) return <Empty description="No verified businesses found"><Text type="secondary">Register a vendor and approve it to populate discovery.</Text></Empty>;
  return <List loading={loading} grid={{ gutter: 14, xs: 1, sm: 1, md: 2 }} dataSource={items || []} renderItem={(item) => {
    const id = item._id || item.id;
    const saved = favorites.some((entry) => (entry._id || entry.id) === id || entry.vendor?._id === id);
    const cover = item.businessCoverImage || item.businessLogo;
    return <List.Item><Card className="business-card" cover={cover ? <img className="business-cover" src={mediaUrl(cover)} alt={`${item.businessName || item.name} cover`} /> : null} title={item.businessName || item.name} extra={<Tag color="green">Verified</Tag>}>
      <Paragraph type="secondary">{item.mainCategory || 'Business'} · {item.area || item.city || item.address || 'Location not set'}</Paragraph>
      <Space wrap><Tag>★ {item.averageRating || 0} ({item.totalReviews || 0})</Tag>{item.distance !== undefined && <Tag>{item.distance} km</Tag>}{item.isAvailable !== false && <Tag color="blue">Available</Tag>}</Space>
      <Divider />
      <Space wrap><Button onClick={() => onOpen(item)}>Details</Button><Button icon={<HeartOutlined />} onClick={() => onFavorite(id)}>{saved ? 'Saved' : 'Save'}</Button><Button icon={<PhoneOutlined />} onClick={() => onContact(item, 'call')}>Call / lead</Button><Button onClick={() => onContact(item, 'whatsapp')}>WhatsApp / lead</Button></Space>
    </Card></List.Item>;
  }} />;
}

function BusinessModal({ selected, onClose, onContact, onReview, reviewForm }) {
  const vendor = selected?.vendor;
  return <Modal open={Boolean(selected)} onCancel={onClose} footer={null} width={760} title={vendor?.businessName || 'Business details'} destroyOnClose>
    {vendor && <>{vendor.businessCoverImage && <Image className="detail-cover" src={mediaUrl(vendor.businessCoverImage)} alt="Business cover" />}<Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}><Descriptions.Item label="Category">{vendor.mainCategory}</Descriptions.Item><Descriptions.Item label="Rating">★ {vendor.averageRating || 0} ({vendor.totalReviews || 0})</Descriptions.Item><Descriptions.Item label="Address">{vendor.address}, {vendor.area}, {vendor.city}</Descriptions.Item><Descriptions.Item label="Contact">{vendor.phoneNumber || vendor.whatsappNumber || 'Not provided'}</Descriptions.Item><Descriptions.Item label="Description" span={2}>{vendor.businessDescription || '—'}</Descriptions.Item></Descriptions>
      <Divider orientation="left">Listings</Divider><List dataSource={selected.listings || []} locale={{ emptyText: 'No active listings' }} renderItem={(listing) => <List.Item>{listing.images?.[0] && <Image className="listing-thumb" src={mediaUrl(listing.images[0])} alt={listing.name} />}<span>{listing.name} · {listing.listingType} · {listing.price ?? 'Price on request'}</span></List.Item>} />
      <Divider orientation="left">Reviews</Divider><List dataSource={selected.reviews || []} locale={{ emptyText: 'No reviews yet' }} renderItem={(review) => <List.Item>{review.rating} ★ — {review.comment}</List.Item>} />
      <Space wrap><Button icon={<PhoneOutlined />} onClick={() => onContact(vendor, 'call')}>Call and create lead</Button><Button onClick={() => onContact(vendor, 'whatsapp')}>WhatsApp and create lead</Button></Space>
      <Divider orientation="left">Add a test review</Divider><Form form={reviewForm} layout="inline" onFinish={onReview}><Form.Item name="rating" rules={[{ required: true }]}><Select placeholder="Rating" style={{ width: 130 }} options={[1,1.5,2,2.5,3,3.5,4,4.5,5].map((value) => ({ value, label: `${value} stars` }))} /></Form.Item><Form.Item name="comment"><Input placeholder="Review comment" style={{ width: 250 }} /></Form.Item><Button type="primary" htmlType="submit">Submit review</Button></Form>
    </>}
  </Modal>;
}

function VendorWorkspace({ page, role, phone, token, run }) {
  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setVendor(await api('/vendor/profile', { token })); }
    catch (err) { if (err.message.toLowerCase().includes('not found')) setVendor(null); else message.error(err.message); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { refresh(); }, [refresh, reload]);
  if (loading && !vendor) return <><FlowGuide role={role} active={2} /><Card><Spin /> Loading vendor workspace…</Card></>;
  if (!vendor) return <><FlowGuide role={role} active={2} /><VendorRegistration role={role} phone={phone} token={token} run={run} onCreated={() => setReload((value) => value + 1)} /></>;
  if (page === 'listings') return <><FlowGuide role={role} active={vendor.isProfileVerified ? 4 : 3} /><ListingWorkspace token={token} vendor={vendor} run={run} canPublish={vendor.isProfileVerified} /></>;
  if (page === 'leads') return <><FlowGuide role={role} active={5} /><LeadWorkspace token={token} run={run} /></>;
  return <>
    <FlowGuide role={role} active={vendor.isProfileVerified ? 4 : 3} />
    <Row gutter={[14, 14]} className="metric-row"><Col xs={12} md={6}><MetricCard title="Verification" value={vendor.isProfileVerified ? 'Approved' : 'Pending'} icon={<CheckCircleOutlined />} color={vendor.isProfileVerified ? '#23a26d' : '#d89614'} /></Col><Col xs={12} md={6}><MetricCard title="Total leads" value={vendor.totalLeads || 0} icon={<ThunderboltOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Profile views" value={vendor.profileViews || 0} icon={<UserOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Listings" value="Manage" icon={<ShopOutlined />} /></Col></Row>
    <Row gutter={[16, 16]}><Col xs={24} lg={15}><Card title="Business profile" extra={<Button icon={<ReloadOutlined />} onClick={() => setReload((value) => value + 1)}>Refresh</Button>}><Descriptions column={{ xs: 1, sm: 2 }} size="small"><Descriptions.Item label="Name">{vendor.businessName}</Descriptions.Item><Descriptions.Item label="Role">{role === 'shopOwner' ? 'Shop owner' : 'Service provider'}</Descriptions.Item><Descriptions.Item label="Category">{vendor.mainCategory}</Descriptions.Item><Descriptions.Item label="Verification"><Tag color={vendor.isProfileVerified ? 'green' : 'orange'}>{vendor.verificationStatus || 'pending'}</Tag></Descriptions.Item><Descriptions.Item label="Address" span={2}>{[vendor.address, vendor.area, vendor.city, vendor.state, vendor.pinCode].filter(Boolean).join(', ')}</Descriptions.Item><Descriptions.Item label="Aadhaar">{vendor.aadhaarNumber || 'Masked'}</Descriptions.Item><Descriptions.Item label="Active">{vendor.isActive ? 'Yes' : 'No'}</Descriptions.Item></Descriptions></Card></Col>
      <Col xs={24} lg={9}><Card title="Next test step"><Paragraph>{vendor.isProfileVerified ? 'Your profile is approved. Create a listing and use a customer test account to contact this business.' : 'Submit an approval through the local admin test panel. Then create a listing and check customer discovery.'}</Paragraph>{!vendor.isProfileVerified && <AdminVerify vendorId={vendor._id || vendor.id} run={run} onVerified={() => setReload((value) => value + 1)} />}</Card></Col></Row>
    <Card className="flow-card" title="Testing flow"><Space wrap><Tag color="green">1. OTP verified</Tag><Tag color="green">2. Role selected</Tag><Tag color={vendor ? 'green' : 'default'}>3. Vendor registered</Tag><Tag color={vendor.isProfileVerified ? 'green' : 'orange'}>4. Admin approval</Tag><Tag color={vendor.isProfileVerified ? 'blue' : 'default'}>5. Listing and customer lead</Tag></Space></Card>
  </>;
}

function VendorRegistration({ role, phone, token, run, onCreated }) {
  const [form] = Form.useForm();
  const [files, setFiles] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const register = async (values) => {
    if (!files.aadhaarFrontImage || !files.aadhaarBackImage) { message.error('Select both Aadhaar images'); return; }
    setSubmitting(true);
    try {
      const payload = new FormData();
      Object.entries({ ...values, role, aadhaarConsent: 'true' }).forEach(([key, value]) => {
        if (value !== undefined && value !== null && typeof value !== 'object') payload.append(key, String(value));
      });
      ['subCategories','workingDays','languagesSpoken','serviceAreas','weeklyHolidays','deliveryAreas'].forEach((key) => {
        if (values[key]) payload.set(key, String(values[key]));
      });
      ['aadhaarFrontImage', 'aadhaarBackImage'].forEach((field) => payload.append(field, files[field]));
      await run(() => api('/vendor/register', { token, method: 'POST', body: payload }), 'Vendor profile submitted for review');
      onCreated();
    } finally { setSubmitting(false); }
  };
  return <div className="registration-wrap"><div className="registration-heading"><Tag color="blue">VENDOR ONBOARDING</Tag><Title level={3}>Register your business</Title><Text type="secondary">Fill the profile fields, upload test documents and submit to MongoDB.</Text></div>
    <Alert type="warning" showIcon message="Use dummy identity details and sample images for local testing only. Uploaded files are stored in MongoDB Atlas GridFS." className="form-alert" />
    <Form form={form} layout="vertical" onFinish={register} initialValues={{ mobileNumber: phone || '', countryCode: '+91', state: 'Maharashtra', city: 'Pune', gender: 'Other', isAvailable: true, emergencyServiceAvailable: false, sellsProducts: true, providesDelivery: false, deliveryType: 'none', priceType: 'starting_from', latitude: 18.5204, longitude: 73.8567 }}>
      <Card title="1. Personal details" className="form-section"><Row gutter={12}><Col xs={24} md={8}><Form.Item name="fullName" label="Full name" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="mobileNumber" label="Login phone number" rules={[{ required: true }, { pattern: /^\d{10}$/, message: 'Use the same 10 digit phone used to log in' }]}><Input maxLength={10} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="whatsappNumber" label="WhatsApp number"><Input maxLength={10} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="email" label="Email"><Input type="email" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="gender" label="Gender"><Select options={['Male','Female','Other'].map((value) => ({ value }))} /></Form.Item></Col></Row></Card>
      <Card title="2. Business and address" className="form-section"><Row gutter={12}><Col xs={24} md={8}><Form.Item name="businessName" label="Business name" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="mainCategory" label="Main category" rules={[{ required: true }]}><Input placeholder="e.g. Electrician" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="subCategories" label="Subcategories"><Input placeholder="Wiring, repairs" /></Form.Item></Col><Col span={24}><Form.Item name="businessDescription" label="Description" rules={[{ required: true }]}><Input.TextArea rows={2} maxLength={500} showCount /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="address" label="Street address" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="area" label="Area" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="city" label="City" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="district" label="District"><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="state" label="State" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="pinCode" label="PIN code" rules={[{ required: true }, { pattern: /^\d{6}$/, message: 'Enter 6 digits' }]}><Input maxLength={6} /></Form.Item></Col><Col xs={12} md={6}><Form.Item name="latitude" label="Latitude"><InputNumber className="full-width" min={-90} max={90} step={0.0001} /></Form.Item></Col><Col xs={12} md={6}><Form.Item name="longitude" label="Longitude"><InputNumber className="full-width" min={-180} max={180} step={0.0001} /></Form.Item></Col></Row></Card>
      {role === 'serviceProvider' ? <Card title="3. Service details" className="form-section"><Row gutter={12}><Col xs={24} md={8}><Form.Item name="yearsOfExperience" label="Years of experience"><InputNumber className="full-width" min={0} max={50} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="workingDays" label="Working days"><Input placeholder="Monday,Tuesday,Wednesday" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="workingHours" label="Working hours"><Input placeholder="09:00-18:00" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="languagesSpoken" label="Languages"><Input placeholder="Hindi,English,Marathi" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="serviceAreas" label="Service areas"><Input placeholder="Baner,Wakad,Hinjewadi" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="maxServiceDistance" label="Service radius (KM)"><InputNumber min={1} max={100} className="full-width" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="priceType" label="Pricing model"><Select options={['fixed','starting_from','depends_on_work'].map((value) => ({ value }))} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="minimumVisitingFee" label="Visiting fee (₹)"><InputNumber min={0} className="full-width" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="startingServicePrice" label="Starting price (₹)"><InputNumber min={0} className="full-width" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="isAvailable" label="Available now"><Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="emergencyServiceAvailable" label="Emergency service"><Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} /></Form.Item></Col></Row></Card> : <Card title="3. Shop details" className="form-section"><Row gutter={12}><Col xs={24} md={8}><Form.Item name="openingTime" label="Opening time"><Input placeholder="09:00" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="closingTime" label="Closing time"><Input placeholder="21:00" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="weeklyHolidays" label="Weekly holidays"><Input placeholder="Sunday" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="establishmentYear" label="Establishment year"><Input placeholder="2018" /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="providesDelivery" label="Provides delivery"><Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="deliveryType" label="Delivery type"><Select options={['own','third_party','none'].map((value) => ({ value }))} /></Form.Item></Col></Row></Card>}
      <Card title="4. Identity files" className="form-section"><Row gutter={16}><Col xs={24} md={8}><Form.Item name="nameAsPerAadhaar" label="Name on Aadhaar" rules={[{ required: true }]}><Input /></Form.Item></Col><Col xs={24} md={8}><Form.Item name="aadhaarNumber" label="12-digit Aadhaar test value" rules={[{ required: true }, { pattern: /^\d{12}$/, message: 'Enter 12 digits' }]}><Input.Password maxLength={12} /></Form.Item></Col><Col xs={24} md={12}><UploadTile label="Aadhaar front image" file={files.aadhaarFrontImage} onChange={(file) => setFiles((value) => ({ ...value, aadhaarFrontImage: file }))} /></Col><Col xs={24} md={12}><UploadTile label="Aadhaar back image" file={files.aadhaarBackImage} onChange={(file) => setFiles((value) => ({ ...value, aadhaarBackImage: file }))} /></Col></Row></Card>
      <div className="submit-row"><Text type="secondary">Review status is pending by default.</Text><Button type="primary" size="large" htmlType="submit" loading={submitting}>Submit vendor registration</Button></div>
    </Form>
  </div>;
}

function UploadTile({ label, file, onChange }) {
  return <div className="upload-tile"><div><InboxOutlined /><span>{label}</span></div><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onChange(event.target.files?.[0])} /><Text type="secondary">{file?.name || 'JPEG, PNG or WebP · max 5 MB'}</Text></div>;
}

function AdminVerify({ vendorId, run, onVerified }) {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const verify = async (values) => {
    setSubmitting(true);
    try {
      await run(() => api(`/admin/vendors/${vendorId}/verify`, { method: 'PATCH', headers: { 'x-admin-api-key': values.adminKey }, body: { status: values.status, notes: values.notes } }), `Vendor ${values.status}`);
      form.resetFields(['adminKey']); onVerified();
    } finally { setSubmitting(false); }
  };
  return <Card title="Local admin verification" className="admin-card"><Alert type="warning" showIcon message="Test-only admin access. The key is sent in a request header and never shown in the API console." className="form-alert" />
    <Form form={form} layout="vertical" onFinish={verify} initialValues={{ status: 'approved' }}><Form.Item name="adminKey" label="ADMIN_API_KEY from backend .env" rules={[{ required: true }]}><Input.Password /></Form.Item><Row gutter={10}><Col xs={24} md={8}><Form.Item name="status" label="Decision"><Select options={[{ value: 'approved', label: 'Approve' }, { value: 'rejected', label: 'Reject' }]} /></Form.Item></Col><Col xs={24} md={16}><Form.Item name="notes" label="Review notes"><Input placeholder="Local test approval" /></Form.Item></Col></Row><Button type="primary" htmlType="submit" loading={submitting}>Save verification</Button></Form>
  </Card>;
}

function ListingWorkspace({ token, vendor, run, canPublish }) {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [form] = Form.useForm();
  const load = async () => { setLoading(true); try { const result = await api('/vendor/listings?page=1&limit=100', { token }); setListings(result.listings || []); } finally { setLoading(false); } };
  useEffect(() => { load().catch((err) => message.error(err.message)); }, [token]);
  const create = async (values) => {
    if (!files.length) { message.error('Add at least one image'); return; }
    const body = new FormData(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== null) body.append(key, String(value)); });
    files.forEach((file) => body.append('images', file));
    await run(() => api('/vendor/listings', { token, method: 'POST', body }), 'Listing created');
    form.resetFields(); setFiles([]); await load();
  };
  const setStatus = async (listing, isActive) => { await run(() => api(`/vendor/listings/${listing._id}/status`, { token, method: 'PATCH', body: { isActive } }), 'Listing status updated'); await load(); };
  const remove = (listing) => Modal.confirm({ title: `Delete “${listing.name}”?`, content: 'This soft-deletes the listing from discovery.', okText: 'Delete', okButtonProps: { danger: true }, onOk: async () => { await run(() => api(`/vendor/listings/${listing._id}`, { token, method: 'DELETE' }), 'Listing deleted'); await load(); } });
  return <Row gutter={[16, 16]}><Col xs={24} xl={9}><Card title="Create listing"><Alert className="form-alert" type={canPublish ? 'success' : 'warning'} showIcon message={canPublish ? `Publishing as ${vendor.businessName}` : 'Admin must approve the vendor before listings can be created.'} /><Form form={form} layout="vertical" onFinish={create}><Form.Item name="listingType" label="Listing type" rules={[{ required: true }]}><Select placeholder="Choose type" options={['product','service','food'].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} /></Form.Item><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="category" label="Category" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="description" label="Description"><Input.TextArea maxLength={500} rows={3} /></Form.Item><Row gutter={10}><Col span={12}><Form.Item name="price" label="Price"><InputNumber min={0} className="full-width" /></Form.Item></Col><Col span={12}><Form.Item name="unit" label="Unit"><Input placeholder="Piece / Kg" /></Form.Item></Col></Row><Form.Item label="Listing images" required><Upload.Dragger accept="image/*" multiple fileList={files.map((file) => ({ uid: file.uid, name: file.name }))} beforeUpload={(file) => { setFiles((current) => [...current, file].slice(0, 10)); return false; }} onRemove={(file) => setFiles((current) => current.filter((item) => item.uid !== file.uid))}><p><InboxOutlined /></p><p>Choose or drop up to 10 image files</p></Upload.Dragger></Form.Item><Button type="primary" htmlType="submit" block disabled={!canPublish}>Create listing</Button></Form></Card></Col>
    <Col xs={24} xl={15}><Card title={`Your listings (${listings.length})`} extra={<Button icon={<ReloadOutlined />} onClick={() => load()}>Refresh</Button>}><Table loading={loading} rowKey="_id" dataSource={listings} pagination={{ pageSize: 8 }} scroll={{ x: 570 }} locale={{ emptyText: 'No listings yet' }} columns={[{ title: 'Image', width: 64, render: (_, item) => item.images?.[0] ? <Image width={38} height={38} className="table-thumb" src={mediaUrl(item.images[0])} alt={item.name} /> : '—' }, { title: 'Listing', dataIndex: 'name' }, { title: 'Type', dataIndex: 'listingType', render: (value) => <Tag>{value}</Tag> }, { title: 'Price', dataIndex: 'price', render: (value) => value == null ? '—' : `₹${value}` }, { title: 'Status', dataIndex: 'isActive', render: (value) => <Tag color={value ? 'green' : 'default'}>{value ? 'Active' : 'Inactive'}</Tag> }, { title: 'Actions', render: (_, item) => <Space><Button size="small" onClick={() => setStatus(item, !item.isActive)}>{item.isActive ? 'Pause' : 'Activate'}</Button><Tooltip title="Soft delete"><Button danger size="small" icon={<DeleteOutlined />} onClick={() => remove(item)} /></Tooltip></Space> }]} /></Card></Col></Row>;
}

function LeadWorkspace({ token, run }) {
  const [leads, setLeads] = useState([]);
  const [counts, setCounts] = useState({});
  const [status, setStatus] = useState();
  const [loading, setLoading] = useState(false);
  const load = async (nextStatus = status) => { setLoading(true); try { const query = new URLSearchParams({ page: '1', limit: '100' }); if (nextStatus) query.set('status', nextStatus); const result = await api(`/vendor/leads?${query}`, { token }); setLeads(result.leads || []); setCounts(result); } finally { setLoading(false); } };
  useEffect(() => { load().catch((err) => message.error(err.message)); }, [token]);
  const update = async (lead, nextStatus) => { await run(() => api(`/vendor/leads/${lead._id}/status`, { token, method: 'PATCH', body: { status: nextStatus, notes: 'Updated from local test UI' } }), 'Lead status updated'); await load(); };
  return <><Row gutter={[14, 14]} className="metric-row"><Col xs={12} md={6}><MetricCard title="New leads" value={counts.newCount || 0} icon={<ThunderboltOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Contacted" value={counts.contactedCount || 0} icon={<PhoneOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Completed" value={counts.completedCount || 0} icon={<CheckCircleOutlined />} /></Col><Col xs={12} md={6}><MetricCard title="Total matching" value={counts.total || 0} icon={<ApiOutlined />} /></Col></Row><Card title="Lead management" extra={<Space><Select allowClear placeholder="All statuses" value={status} onChange={(value) => { setStatus(value); load(value); }} style={{ width: 150 }} options={['newLead','contacted','completed','cancelled'].map((value) => ({ value, label: value }))} /><Button icon={<ReloadOutlined />} onClick={() => load()}>Refresh</Button></Space>}><Table loading={loading} rowKey="_id" dataSource={leads} pagination={{ pageSize: 10 }} locale={{ emptyText: 'No leads. Use a customer test account to contact the business.' }} columns={[{ title: 'Contact type', dataIndex: 'contactType', render: (value) => <Tag>{value}</Tag> }, { title: 'Customer', render: (_, item) => item.customer?.name || 'Guest' }, { title: 'Message', dataIndex: 'message', ellipsis: true }, { title: 'Received', dataIndex: 'createdAt', render: (value) => new Date(value).toLocaleString() }, { title: 'Status', dataIndex: 'status', render: (value, lead) => <Select value={value} onChange={(next) => update(lead, next)} style={{ width: 130 }} options={['newLead','contacted','completed','cancelled'].filter((item) => item !== 'newLead' || value === item).map((item) => ({ value: item, label: item }))} /> }]} /></Card></>;
}

function FlowGuide({ role, active }) {
  const steps = [
    { title: 'Sign in', description: 'Request + verify OTP' },
    { title: 'Choose role', description: 'Lock account role' },
    { title: 'Vendor profile', description: 'Submit onboarding' },
    { title: 'Verification', description: 'Admin approval' },
    { title: 'Listing', description: 'Publish a listing' },
    { title: 'Customer + leads', description: 'Discover and contact' }
  ];
  const note = role === 'user'
    ? 'Customer checks use this account. Vendor steps require a second phone number because the backend locks each account role.'
    : 'Follow the vendor stages in order. After approval and listing, use a separate customer test account to create a lead.';
  return <Card className="workflow-card" size="small"><div className="workflow-heading"><div><Text strong>End-to-end workflow</Text><div><Text type="secondary">{note}</Text></div></div><Tag color={active >= 5 ? 'green' : 'blue'}>STEP {active + 1} / 6</Tag></div><div className="workflow-steps"><Steps size="small" current={active} responsive items={steps} /></div></Card>;
}

function ApiRequestRunner({ token, run }) {
  const [form] = Form.useForm();
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const send = async (values) => {
    const path = values.path.trim();
    if (!path.startsWith('/') || path.startsWith('//')) { message.error('Use a path relative to the API base, e.g. /businesses'); return; }
    let body;
    if (values.body?.trim() && !['GET','DELETE'].includes(values.method)) {
      try { body = JSON.parse(values.body); }
      catch { message.error('Request body must be valid JSON'); return; }
    }
    setSending(true); setResult(null); setFailed(false);
    try {
      const data = await run(() => api(path, { method: values.method, token: values.useToken ? token : undefined, body }));
      setResult(data ?? { message: 'Request completed with no content' });
    } catch (err) { setFailed(true); setResult({ error: err.message, status: err.apiEntry?.status || 'NETWORK' }); }
    finally { setSending(false); }
  };
  return <div className="request-runner"><Alert className="form-alert" type="info" showIcon message={`Base URL: ${API}`} description="Try any API route here. Successful and failed requests are automatically added to Request history." />
    <Form form={form} layout="vertical" onFinish={send} initialValues={{ method: 'GET', path: '/businesses?page=1&limit=10', useToken: Boolean(token), body: '' }}>
      <Row gutter={10} align="bottom"><Col xs={24} sm={6}><Form.Item name="method" label="HTTP method"><Select options={['GET','POST','PUT','PATCH','DELETE'].map((value) => ({ value }))} /></Form.Item></Col><Col xs={24} sm={18}><Form.Item name="path" label="Endpoint path" rules={[{ required: true }]}><Input placeholder="/businesses or /auth/login" /></Form.Item></Col></Row>
      <Form.Item name="body" label="JSON request body"><Input.TextArea rows={7} placeholder={'{\n  "phone": "9876543210",\n  "countryCode": "+91"\n}'} /></Form.Item>
      <div className="runner-actions"><Space><Form.Item name="useToken" valuePropName="checked" noStyle><Switch size="small" /></Form.Item><Text>Attach current access token</Text></Space><Button type="primary" htmlType="submit" loading={sending} icon={<ApiOutlined />}>Send request</Button></div>
    </Form>
    {result !== null && <div className="runner-result"><div className="runner-result-head"><Text strong>Latest response</Text><Tag color={failed ? 'red' : 'green'}>{failed ? 'Error' : 'Success'}</Tag></div><pre className="json-view">{JSON.stringify(result, null, 2)}</pre></div>}
  </div>;
}

function MetricCard({ title, value, icon, color = '#2876df' }) {
  return <Card className="metric-card"><Statistic title={title} value={value} prefix={<span style={{ color }}>{icon}</span>} /></Card>;
}

export default App;
