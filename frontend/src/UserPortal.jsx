import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Avatar, Badge, Button, Card, Col, Descriptions, Empty, Form, Input, InputNumber, Layout, List, Modal, Pagination, Popconfirm, Rate, Row, Select, Skeleton, Space, Spin, Statistic, Switch, Tag, Typography, Upload, Checkbox, message } from 'antd';
import { EnvironmentOutlined, HeartFilled, HomeOutlined, LoginOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, ShopOutlined, StarFilled, UploadOutlined, UserOutlined } from '@ant-design/icons';
import './vendor-portal.css';

const { Content } = Layout;
const { Title, Text, Paragraph } = Typography;
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const media = (src) => !src ? '' : src.startsWith('/') ? `${API.replace(/\/api\/v1\/?$/, '')}${src}` : src;
const fallback = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="480" height="300"%3E%3Crect width="100%25" height="100%25" fill="%23edf2f8"/%3E%3Ctext x="50%25" y="52%25" text-anchor="middle" fill="%23798aa3" font-family="Arial" font-size="22"%3EFixingMitra%3C/text%3E%3C/svg%3E';

async function api(path, token, options = {}) {
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const raw = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok || raw?.success === false) throw new Error(raw?.error?.message || `Request failed (${response.status})`);
  return raw?.data ?? raw;
}
function ImageBox({ src, alt, className = '' }) { return <img className={`portal-image ${className}`} src={media(src) || fallback} alt={alt || 'FixingMitra'} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = fallback; }} />; }

function CustomerJobDetails({ job, onClose, contacts }) {
  if (!job) return null;
  return <Modal open title={job.postName} width={760} footer={null} onCancel={onClose} className="customer-job-detail-modal">
    <ImageBox src={job.image} alt={job.postName} className="customer-job-detail-image" />
    <Space wrap className="customer-job-detail-tags"><Tag color="blue">{job.postType?.name || 'Job opportunity'}</Tag><Tag color="green">Active</Tag>{job.isFavorite && <Tag color="magenta">♥ Featured</Tag>}</Space>
    <Title level={3}>{job.postName}</Title><Text strong>{job.vendorBusinessName}</Text>
    <Descriptions className="customer-job-description" column={{ xs: 1, sm: 2 }} bordered size="small">
      <Descriptions.Item label="Salary">{job.salaryRange || 'Discuss with employer'}</Descriptions.Item>
      <Descriptions.Item label="Valid until">{job.validTill ? new Date(job.validTill).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</Descriptions.Item>
      <Descriptions.Item label="Mobile">{job.vendorMobileNumber || '—'}</Descriptions.Item>
      <Descriptions.Item label="WhatsApp">{job.whatsappNumber || '—'}</Descriptions.Item>
      {job.email && <Descriptions.Item label="Email">{job.email}</Descriptions.Item>}
    </Descriptions>
    <Title level={5}>About this role</Title><Paragraph className="customer-job-full-description">{job.description}</Paragraph>
    <div className="customer-job-contact-actions">{contacts(job)}</div>
  </Modal>;
}

function VendorJobEditor({ open, onClose, onSave, form, postTypes, job, image, setImage, loading }) {
  const today = new Date().toISOString().slice(0, 10);
  return <Modal open={open} title={job ? 'Update job post' : 'Create a job post'} width={720} okText={job ? 'Save changes' : 'Publish job'} confirmLoading={loading} onOk={() => form.submit()} onCancel={onClose} destroyOnClose>
    <Alert className="job-editor-note" type="info" showIcon message="Fields marked required must be complete. Jobs need an active post type, future validity date, and one image to publish." />
    {job?.image && !image && <ImageBox src={job.image} alt={job.postName} className="vendor-job-current-image" />}
    <Form form={form} layout="vertical" onFinish={onSave} initialValues={{ salaryCurrency: 'INR', isActive: true, vendorMobileNumber: '', whatsappNumber: '', email: '' }}>
      <Form.Item name="postName" label="Job title" rules={[{ required: true, whitespace: true, max: 120 }]}><Input size="large" maxLength={120} placeholder="e.g. Electrician, shop assistant" /></Form.Item>
      <Form.Item name="description" label="Job description" rules={[{ required: true, whitespace: true, max: 5000 }]}><Input.TextArea rows={5} maxLength={5000} showCount placeholder="Describe responsibilities, skills, and experience" /></Form.Item>
      <Form.Item name="postType" label="Post type" rules={[{ required: true, message: 'Select an active post type' }]}><Select size="large" showSearch optionFilterProp="label" placeholder="Select post type" options={postTypes.map(type => ({ value: type._id, label: type.name }))} /></Form.Item>
      <Row gutter={12}>
        <Col xs={24} md={8}><Form.Item name="vendorMobileNumber" label="Job contact mobile"><Input size="large" type="tel" autoComplete="tel" placeholder="Optional" /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="whatsappNumber" label="WhatsApp number"><Input size="large" type="tel" autoComplete="tel" placeholder="Optional" /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="email" label="Job contact email" rules={[{ type: 'email', message: 'Enter a valid email address' }]}><Input size="large" type="email" autoComplete="email" placeholder="Optional" /></Form.Item></Col>
      </Row>
      <Row gutter={12}>
        <Col xs={24} sm={8}><Form.Item name="salaryMin" label="Minimum salary" dependencies={['salaryMax']} rules={[{ type: 'number', min: 0, message: 'Salary cannot be negative' }, { validator: (_, value) => value != null && form.getFieldValue('salaryMax') != null && value > form.getFieldValue('salaryMax') ? Promise.reject(new Error('Minimum cannot exceed maximum')) : Promise.resolve() }]}><InputNumber className="full-width" min={0} precision={0} placeholder="Optional" /></Form.Item></Col>
        <Col xs={24} sm={8}><Form.Item name="salaryMax" label="Maximum salary" dependencies={['salaryMin']} rules={[{ type: 'number', min: 0, message: 'Salary cannot be negative' }, { validator: (_, value) => value != null && form.getFieldValue('salaryMin') != null && value < form.getFieldValue('salaryMin') ? Promise.reject(new Error('Maximum must be at least minimum')) : Promise.resolve() }]}><InputNumber className="full-width" min={0} precision={0} placeholder="Optional" /></Form.Item></Col>
        <Col xs={24} sm={8}><Form.Item name="salaryCurrency" label="Currency"><Select options={[{ value: 'INR', label: 'INR · ₹' }]} /></Form.Item></Col>
      </Row>
      <Row gutter={12} align="middle"><Col xs={24} sm={14}><Form.Item name="validTill" label="Application valid until" rules={[{ required: true, message: 'Choose a future date' }, { validator: (_, value) => value && value <= today ? Promise.reject(new Error('Choose a date after today')) : Promise.resolve() }]}><Input type="date" min={today} size="large" /></Form.Item></Col><Col xs={24} sm={10}><Form.Item name="isActive" label="Publish status" valuePropName="checked"><Switch checkedChildren="Active" unCheckedChildren="Paused" /></Form.Item></Col></Row>
      <Form.Item label={job ? 'Replace job image (optional)' : 'Job image (required)'}><Upload accept="image/jpeg,image/png,image/webp" maxCount={1} listType="picture" beforeUpload={file => { setImage(file); return false; }} onRemove={() => { setImage(null); return true; }}><Button icon={<UploadOutlined/>}>{image ? 'Change image' : 'Choose image'}</Button></Upload></Form.Item>
    </Form>
  </Modal>;
}

export default function UserPortal({ mode = 'user' }) {
  const vendorMode = mode === 'vendor';
  const storageKey = `fm-${mode}-access`;
  const [token, setToken] = useState(() => sessionStorage.getItem(storageKey) || '');
  const [user, setUser] = useState(() => { try { return JSON.parse(sessionStorage.getItem(`fm-${mode}-user`) || 'null'); } catch { return null; } });
  const [screen, setScreen] = useState(vendorMode ? 'dashboard' : 'home');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobTitleSearch, setJobTitleSearch] = useState('');
  const [jobPostTypeFilter, setJobPostTypeFilter] = useState(undefined);
  const [jobPage, setJobPage] = useState(1);
  const [jobModal, setJobModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [jobImage, setJobImage] = useState(null);
  const [search, setSearch] = useState('');
  const [files, setFiles] = useState({});
  const listingImagesRef = useRef([]);
  const [authForm] = Form.useForm(); const [addressForm] = Form.useForm(); const [profileForm] = Form.useForm(); const [emailOtpForm] = Form.useForm();
  const [emailOtpRequested, setEmailOtpRequested] = useState(false);
  const [emailOtpLoading, setEmailOtpLoading] = useState(false);
  const [vendorForm] = Form.useForm(); const [listingForm] = Form.useForm(); const [reviewForm] = Form.useForm(); const [jobForm] = Form.useForm();
  const [toast, holder] = message.useMessage();

  const setSession = (payload) => { sessionStorage.setItem(storageKey, payload.accessToken); sessionStorage.setItem(`fm-${mode}-user`, JSON.stringify(payload.user)); setToken(payload.accessToken); setUser(payload.user); };
  const logout = () => { sessionStorage.removeItem(storageKey); sessionStorage.removeItem(`fm-${mode}-user`); setToken(''); setUser(null); setData({}); setOtpSent(false); setEmailOtpRequested(false); emailOtpForm.resetFields(); setFiles({}); };
  const load = useCallback(async (target = screen, activeToken = token) => {
    if (!activeToken) return;
    setLoading(true); setError('');
    try {
      let result;
      if (vendorMode) {
        const map = { dashboard: '/vendor/statistics', profile: '/vendor/profile', listings: '/vendor/listings', jobs: '/vendor/jobs?page=1&limit=100', leads: '/vendor/leads' };
        result = await api(map[target] || '/vendor/statistics', activeToken);
        if (target === 'dashboard') {
          const listingResult = await api('/vendor/listings', activeToken);
          result.totalListings = listingResult.listings?.length || 0;
        }
        if (target === 'profile') {
          const categories = await api('/categories');
          const categoryType = user?.role === 'shopOwner' ? 'shop' : 'service';
          setData(old => ({ ...old, categories: { ...categories, categories: (categories.categories || []).filter(category => category.categoryType === categoryType) } }));
        }
      } else {
        if (target === 'home') result = await api('/customer/home', activeToken);
        else if (target === 'addresses') result = await api('/customer/addresses', activeToken);
        else if (target === 'profile') result = await api('/customer/profile', activeToken);
        else if (target === 'favorites') result = await api('/customer/favorites', activeToken);
        else if (target === 'jobs') result = await api(`/customer/jobs/nearby?page=${jobPage}&limit=12`, activeToken);
        else if (target === 'job-search') {
          const params = new URLSearchParams();
          if (jobTitleSearch.trim()) params.set('title', jobTitleSearch.trim());
          if (jobPostTypeFilter) params.set('postType', jobPostTypeFilter);
          params.set('page', String(jobPage)); params.set('limit', '12');
          result = await api(`/customer/jobs/search?${params}`, activeToken);
        }
        else if (target === 'categories') result = await api('/categories');
        else if (target.startsWith('content:')) result = await api(`/content/${target.slice(8)}`);
        else if (target.startsWith('category:')) result = await api(`/categories/${target.slice(9)}/businesses`, activeToken);
        else if (target === 'search') result = data.search || { businesses: [] };
        else result = {};
      }
      setData(old => ({ ...old, [target]: result }));
    if (target === 'profile' && !vendorMode) profileForm.setFieldsValue(result);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [token, screen, vendorMode, data.search, profileForm, user?.role, jobTitleSearch, jobPostTypeFilter, jobPage]);
  useEffect(() => { if (token) load(screen); }, [token, screen, jobPage, jobTitleSearch, jobPostTypeFilter]);
  useEffect(() => {
    if (vendorMode && token) api('/categories').then(categories => {
      const categoryType = user?.role === 'shopOwner' ? 'shop' : 'service';
      setData(old => ({ ...old, categories: { ...categories, categories: (categories.categories || []).filter(category => category.categoryType === categoryType) } }));
    }).catch(() => {});
  }, [vendorMode, token, user?.role]);
  useEffect(() => {
    if (!token) return;
    const path = vendorMode ? '/vendor/job-post-types' : '/customer/jobs/post-types';
    api(path, token).then(result => setData(old => ({ ...old, jobPostTypes: result.postTypes || [] }))).catch(() => {});
  }, [vendorMode, token]);
  useEffect(() => {
    if (vendorMode && screen === 'profile' && data.profile) {
      const profile = data.profile;
      vendorForm.setFieldsValue({ ...profile, latitude: profile.location?.coordinates?.[1], longitude: profile.location?.coordinates?.[0], role: user?.role });
    }
  }, [vendorMode, screen, data.profile, user, vendorForm]);

  const mutate = async (path, method, body, successText, isForm = false) => {
    try { const result = await api(path, token, { method, body: body == null ? undefined : isForm ? body : JSON.stringify(body) }); toast.success(successText); await load(screen); return result; }
    catch (e) { toast.error(e.message); return null; }
  };
  const saveCustomerProfile = async (values) => {
    const form = new FormData();
    ['name', 'email', 'gender', 'dateOfBirth'].forEach((field) => {
      if (values[field] !== undefined && values[field] !== null) form.append(field, values[field]);
    });
    if (files.profilePhoto) form.append('profilePhoto', files.profilePhoto);
    const previousEmail = String(data.profile?.email || '').trim().toLowerCase();
    const result = await mutate('/customer/profile', 'PUT', form, 'Profile updated', true);
    if (result) {
      setFiles((currentFiles) => ({ ...currentFiles, profilePhoto: null }));
      if (previousEmail !== String(values.email || '').trim().toLowerCase()) {
        setEmailOtpRequested(false);
        emailOtpForm.resetFields();
      }
    }
  };
  const requestCustomerEmailOtp = async () => {
    const email = String(data.profile?.email || '').trim().toLowerCase();
    if (!email) { toast.error('Add an email address and save your profile first.'); return; }
    setEmailOtpLoading(true);
    try {
      const result = await api('/customer/email-verification/request-otp', token, { method: 'POST', body: JSON.stringify({ email }) });
      setEmailOtpRequested(true);
      emailOtpForm.setFieldsValue({ email, otp: '' });
      toast.success(result.message || 'Verification code sent to your email');
    } catch (e) { toast.error(e.message); }
    finally { setEmailOtpLoading(false); }
  };
  const verifyCustomerEmailOtp = async (values) => {
    setEmailOtpLoading(true);
    try {
      const result = await api('/customer/email-verification/verify-otp', token, { method: 'POST', body: JSON.stringify({ ...values, email: String(values.email || '').trim().toLowerCase() }) });
      setEmailOtpRequested(false);
      emailOtpForm.resetFields();
      setData(old => ({ ...old, profile: { ...old.profile, email: result.email || values.email, isEmailVerified: true } }));
      toast.success(result.message || 'Email verified successfully');
    } catch (e) { toast.error(e.message); }
    finally { setEmailOtpLoading(false); }
  };
  const startOtp = async (values) => { try { await api('/auth/login', '', { method: 'POST', body: JSON.stringify({ phone: values.phone, countryCode: '+91' }) }); setPhone(values.phone); setOtpSent(true); toast.success('OTP sent. Mock mode uses the configured development OTP.'); } catch (e) { toast.error(e.message); } };
  const verifyOtp = async (values) => {
    try {
      const result = await api('/auth/verify-otp', '', { method: 'POST', body: JSON.stringify({ phone, countryCode: '+91', otp: values.otp }) });
      let activeUser = result.user;
      const role = vendorMode ? (activeUser.role === 'shopOwner' ? 'shopOwner' : 'serviceProvider') : 'user';
      if (!activeUser.role || activeUser.isNewUser) { await api('/auth/role', result.accessToken, { method: 'PATCH', body: JSON.stringify({ role }) }); activeUser = { ...activeUser, role }; }
      else if (vendorMode && !['serviceProvider', 'shopOwner'].includes(activeUser.role)) throw new Error('This account is registered as a customer. Use another phone or open User view.');
      else if (!vendorMode && activeUser.role !== 'user') throw new Error('This account is registered as a business. Open Vendor view.');
      setSession({ ...result, user: activeUser });
    } catch (e) { toast.error(e.message); }
  };
  const doSearch = async () => { if (!search.trim()) return; setLoading(true); try { const result = await api(`/businesses/search?q=${encodeURIComponent(search.trim())}`, token); setData(old => ({ ...old, search: result })); setScreen('search'); } catch (e) { setError(e.message); } finally { setLoading(false); } };
  const searchJobs = (values) => { if (!values.title?.trim() && !values.postType) { toast.error('Enter a job title or choose a post type'); return; } setJobPage(1); setJobTitleSearch(values.title || ''); setJobPostTypeFilter(values.postType || undefined); setScreen('job-search'); };
  const openJob = async (jobId) => { setLoading(true); try { const result = await api(`/customer/jobs/${jobId}`, token); setSelectedJob(result); } catch (e) { toast.error(e.message); } finally { setLoading(false); } };
  const openJobForm = (job = null) => {
    setEditingJob(job); setJobImage(null);
    jobForm.resetFields();
    if (job) jobForm.setFieldsValue({ ...job, vendorMobileNumber: job.vendorMobileNumber ?? '', whatsappNumber: job.whatsappNumber ?? '', email: job.email ?? '', postType: job.postType?._id || job.postType, validTill: String(job.validTill || job.validUntil || '').slice(0, 10), isActive: job.isActive !== false });
    else jobForm.setFieldsValue({ salaryCurrency: 'INR', isActive: true, vendorMobileNumber: '', whatsappNumber: '', email: '' });
    setJobModal(true);
  };
  const saveJob = async (values) => {
    if (!editingJob && !jobImage) { toast.error('A job image is required'); return; }
    const form = new FormData();
    const jobContactFields = new Set(['vendorMobileNumber', 'whatsappNumber', 'email']);
    Object.entries(values).forEach(([key, value]) => {
      if (jobContactFields.has(key)) form.append(key, value == null ? '' : String(value));
      else if (value !== undefined && value !== null && value !== '') form.append(key, String(value));
    });
    if (jobImage) form.append('image', jobImage);
    try {
      await api(editingJob ? `/vendor/jobs/${editingJob._id}` : '/vendor/jobs', token, { method: editingJob ? 'PUT' : 'POST', body: form });
      toast.success(editingJob ? 'Job updated' : 'Job published'); setJobModal(false); setEditingJob(null); setJobImage(null); jobForm.resetFields(); await load('jobs');
    } catch (e) { toast.error(e.message); }
  };
  const jobContacts = (job) => {
    const phoneNumber = String(job?.vendorMobileNumber || '').replace(/\D/g, '');
    const whatsappNumber = String(job?.whatsappNumber || '').replace(/\D/g, '');
    return <Space wrap>{phoneNumber && <Button type="primary" href={`tel:${phoneNumber}`}>Call employer</Button>}{whatsappNumber && <Button href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">WhatsApp</Button>}{job?.email && <Button href={`mailto:${job.email}`}>Email</Button>}</Space>;
  };

  if (!token) return <div className="portal-auth-wrap">{holder}<Card className="portal-auth-card"><div className="auth-brand"><span className="portal-brand-mark">FM</span><Tag color={vendorMode ? 'purple' : 'blue'}>{vendorMode ? 'VENDOR / BUSINESS' : 'USER APP'}</Tag></div><Title level={2}>{otpSent ? 'Verify your number' : vendorMode ? 'Business sign in' : 'Welcome back'}</Title><Paragraph type="secondary">{otpSent ? `Enter the one-time code sent for +91 ${phone}` : 'Use the API OTP flow to sign in or create a test account.'}</Paragraph>{error && <Alert type="error" showIcon message={error} />}<Form form={authForm} layout="vertical" onFinish={otpSent ? verifyOtp : startOtp}>
    {otpSent ? <><Form.Item name="otp" label="One-time password" rules={[{ required: true }]}><Input size="large" inputMode="numeric" maxLength={6} placeholder="6 digit OTP" /></Form.Item><Space><Button onClick={() => setOtpSent(false)}>Change number</Button><Button type="primary" htmlType="submit">Verify & continue</Button></Space></> : <><Form.Item name="phone" label="Mobile number" rules={[{ required: true, pattern: /^[6-9]\d{9}$/, message: 'Enter a 10 digit Indian mobile number' }]}><Input size="large" addonBefore="+91" maxLength={10} inputMode="tel" placeholder="9876543210" /></Form.Item><Button block type="primary" size="large" htmlType="submit" icon={<LoginOutlined />}>Send OTP</Button></>}</Form><div className="auth-footnote">Mock OTP is configured by the backend in development. No OTP is displayed in this screen.</div></Card></div>;

  const userNav = [['home','Home'],['jobs','Find jobs'],['categories','Categories'],['addresses','My addresses'],['favorites','Favorites'],['profile','Profile'],['content:about-us','About Us'],['content:privacy-policy','Privacy Policy'],['content:terms-and-conditions','Terms & Conditions']];
  const vendorNav = [['dashboard','Overview'],['profile','Business profile'],['listings','Products & services'],['jobs','Jobs'],['leads','Customer leads']];
  const nav = vendorMode ? vendorNav : userNav;
  const openBusiness = async (id) => { setLoading(true); try { const result = await api(`/businesses/${id}`, token); setSelectedBusiness(result); } catch (e) { toast.error(e.message); } finally { setLoading(false); } };
  const cards = (items = []) => items.length ? <Row gutter={[16,16]}>{items.map((b, i) => { const id = b._id || b.id || b.vendorId; const name = b.businessName || b.name || 'Local business'; const image = b.businessCoverImage || b.businessLogo || b.image || b.images?.[0]; const open = b.isOpen ?? b.openStatus === 'open'; return <Col xs={24} sm={12} lg={8} xl={6} key={id || i}><Card hoverable className="business-card" cover={<div className="business-cover"><ImageBox src={image} alt={name} /></div>} onClick={() => id && openBusiness(id)}><div className="business-card-title"><b>{name}</b>{(b.isOpen !== undefined || b.openStatus) && <Badge status={open ? 'success' : 'default'} text={open ? 'Open' : 'Closed'} />}</div><Text type="secondary">{b.mainCategory || b.category || b.businessType || 'Local service'}</Text><div className="business-meta"><span><StarFilled /> {b.averageRating || b.rating || 'New'} ({b.totalReviews ?? b.reviewCount ?? 0})</span><span>{(b.distanceKm ?? b.distance) != null ? `${b.distanceKm ?? b.distance} km` : ''}</span></div><Paragraph ellipsis={{ rows: 2 }}>{b.businessDescription || b.description || b.address || 'Explore services and products from this business.'}</Paragraph><Button type="link" onClick={(e) => { e.stopPropagation(); openBusiness(id); }}>View business →</Button></Card></Col>; })}</Row> : <Empty description="No businesses found yet" />;
  const pageTitle = nav.find(([id]) => id === screen)?.[1] || (screen.startsWith('category:') ? 'Businesses nearby' : screen === 'search' ? 'Search results' : screen.startsWith('content:') ? screen.slice(8).replaceAll('-', ' ') : 'Workspace');
  const renderUser = () => {
    const current = data[screen] || {};
    if (screen === 'home') return <><div className="portal-hero"><div><span className="portal-eyebrow">GOOD SERVICES, CLOSER</span><Title>Find trusted help around you</Title><Text type="secondary">Local businesses picked from your saved address.</Text><div className="portal-search"><Input size="large" value={search} onChange={e=>setSearch(e.target.value)} onPressEnter={doSearch} placeholder="Search business or category" prefix={<SearchOutlined />} /><Button type="primary" size="large" onClick={doSearch}>Search</Button></div>{data.home?.location && <Tag icon={<EnvironmentOutlined />}>{data.home.location.address}</Tag>}</div><div className="hero-art"><ShopOutlined /></div></div>{loading && !data.home ? <Skeleton active /> : <><section className="portal-section"><div className="section-head"><div><Title level={3}>Offers & updates</Title><Text type="secondary">Explore what’s new</Text></div></div>{current.banners?.length ? <Row gutter={[12,12]}>{current.banners.map((b,i)=><Col xs={24} md={12} key={b.id||i}><Card className="banner-card" cover={<ImageBox src={b.image} alt={b.title}/>}><Title level={4}>{b.title}</Title><Paragraph>{b.description || 'Discover services and offers near you.'}</Paragraph></Card></Col>)}</Row> : <Card className="soft-empty">Banners will appear here when configured by Admin.</Card>}</section><section className="portal-section"><div className="section-head"><div><Title level={3}>Browse categories</Title><Text type="secondary">Pick a category to discover nearby businesses</Text></div><Button type="link" onClick={()=>setScreen('categories')}>All categories</Button></div>{current.categories?.length ? <Row gutter={[12,12]}>{current.categories.map((c,i)=><Col xs={12} sm={8} md={6} lg={4} key={c.id||i}><Card hoverable className="category-card" onClick={()=>{setScreen(`category:${c.id}`);}} cover={<ImageBox src={c.image} alt={c.title} />}><b>{c.title}</b></Card></Col>)}</Row> : <Empty description="Add categories in Admin to populate this section"/>}</section><section className="portal-section"><div className="section-head"><div><Title level={3}>Near you</Title><Text type="secondary">Businesses within 40 km of your active address</Text></div><Button icon={<ReloadOutlined/>} onClick={()=>load('home')}>Refresh</Button></div>{cards(current.businesses || [])}</section></>}</>;
    if (screen === 'jobs' || screen === 'job-search') return <>
      <Card className="job-search-panel"><div><Title level={3}>{screen === 'jobs' ? 'Jobs near you' : 'Search results'}</Title><Text type="secondary">{screen==='jobs'?'Active opportunities within 40 km of your saved location.':'Find active roles by title or post type.'}</Text></div><Form layout="vertical" className="job-search-form" onFinish={searchJobs} initialValues={{ title: jobTitleSearch, postType: jobPostTypeFilter }}><Row gutter={12} align="bottom"><Col xs={24} md={11}><Form.Item name="title" label="Job title"><Input size="large" allowClear placeholder="e.g. Electrician, store assistant" prefix={<SearchOutlined/>}/></Form.Item></Col><Col xs={24} md={9}><Form.Item name="postType" label="Post type"><Select size="large" allowClear showSearch optionFilterProp="label" placeholder="All post types" options={(data.jobPostTypes||[]).map(type=>({value:type._id,label:type.name}))}/></Form.Item></Col><Col xs={24} md={4}><Form.Item><Button block size="large" type="primary" htmlType="submit">Search jobs</Button></Form.Item></Col></Row></Form>{screen==='job-search'&&<Button type="link" onClick={()=>{setJobTitleSearch('');setJobPostTypeFilter(undefined);setScreen('jobs');}}>Clear search · back to nearby</Button>}</Card>
      <div className="job-results-heading"><div><Title level={4}>{screen==='jobs'?'Available near your location':'Matching opportunities'}</Title><Text type="secondary">{current.total ?? current.jobs?.length ?? 0} jobs found</Text></div><Button icon={<ReloadOutlined/>} onClick={()=>load(screen)}>Refresh</Button></div>
      {current.jobs?.length ? <Row gutter={[16,16]}>{current.jobs.map(job=><Col xs={24} sm={12} xl={8} key={job._id}><Card hoverable className="job-customer-card" cover={<ImageBox src={job.image} alt={job.postName} className="job-card-image"/>} onClick={()=>openJob(job._id)}><div className="job-card-top"><Tag color="blue">{job.postType?.name||'Opportunity'}</Tag>{job.isFavorite&&<Tag color="magenta">♥ Featured</Tag>}</div><Title level={4}>{job.postName}</Title><Text strong>{job.vendorBusinessName}</Text><div className="job-card-meta"><span>{job.salaryRange||'Salary discussed with employer'}</span><span>{job.distanceKm!=null?`${job.distanceKm} km away`:''}</span></div><Paragraph ellipsis={{rows:2}}>{job.description}</Paragraph><Text type="secondary">Apply before {job.validTill?new Date(job.validTill).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'date not available'}</Text><div><Button type="link" onClick={e=>{e.stopPropagation();openJob(job._id);}}>View details →</Button></div></Card></Col>)}</Row> : <Empty description={screen==='jobs'?'No active jobs within 40 km yet':'No jobs match your search'}><Space wrap><Button onClick={()=>{setJobPage(1);setScreen('addresses');}}>Check saved location</Button><Button type="primary" onClick={()=>{setJobPage(1);setScreen('jobs');}}>Browse nearby jobs</Button></Space></Empty>}
      {current.totalPages > 1 && <Pagination className="job-pagination" current={current.page || jobPage} pageSize={current.limit || 12} total={current.total || 0} onChange={page => setJobPage(page)} showSizeChanger={false} />}
    </>;
    if (screen === 'categories') return <><Title level={3}>Service & shop categories</Title>{loading ? <Skeleton active/> : current.categories?.length ? <Row gutter={[14,14]}>{current.categories.map(c=><Col xs={12} sm={8} md={6} key={c._id}><Card hoverable className="category-card" cover={<ImageBox src={c.image} alt={c.name}/>} onClick={()=>setScreen(`category:${c._id}`)}><b>{c.name}</b><Text type="secondary">{c.groupName || 'Local services'}</Text></Card></Col>)}</Row> : <Empty description="No active categories yet"/>}</>;
    if (screen.startsWith('category:') || screen === 'search') return <><Title level={3}>{pageTitle}</Title>{loading ? <Skeleton active/> : cards(current.businesses || current.results || [])}</>;
    if (screen === 'addresses') return <><div className="section-head"><div><Title level={3}>Saved addresses</Title><Text type="secondary">Nearby results use your currently active address.</Text></div><Button type="primary" icon={<PlusOutlined/>} onClick={()=>Modal.confirm({title:'Add address', icon:null, content:<Form form={addressForm} layout="vertical"><Form.Item name="fullAddress" label="Full address" rules={[{required:true,min:3}]}><Input.TextArea rows={2} placeholder="House, street, area, Jaipur"/></Form.Item><Row gutter={12}><Col span={12}><Form.Item name="latitude" label="Latitude" rules={[{required:true}]}><InputNumber className="full-width" min={-90} max={90} step={0.000001}/></Form.Item></Col><Col span={12}><Form.Item name="longitude" label="Longitude" rules={[{required:true}]}><InputNumber className="full-width" min={-180} max={180} step={0.000001}/></Form.Item></Col></Row><Button type="primary" onClick={async()=>{try{const values=await addressForm.validateFields();const r=await mutate('/customer/addresses','POST',values,'Address saved');if(r)Modal.destroyAll();}catch{}}}>Save address</Button></Form>, okButtonProps:{style:{display:'none'}}, cancelText:'Close', onCancel:()=>addressForm.resetFields()})}>Add address</Button></div>{(current.addresses||[]).length ? <List className="address-list" dataSource={current.addresses} renderItem={a=><List.Item actions={[a.isActive?<Tag color="green">Active location</Tag>:<Button size="small" onClick={()=>mutate(`/customer/addresses/${a._id}/active`,'PATCH',{},'Active address changed')}>Use this address</Button>,<Button danger size="small" onClick={()=>mutate(`/customer/addresses/${a._id}`,'DELETE',undefined,'Address deleted')}>Delete</Button>]}><List.Item.Meta avatar={<Avatar icon={<EnvironmentOutlined/>}/>} title={a.fullAddress} description={`${a.latitude}, ${a.longitude}`}/></List.Item>}/>:<Empty description="Add your first address to load nearby businesses"/>}</>;
    if (screen === 'favorites') return <><Title level={3}>Saved businesses</Title>{cards((current.favorites||[]).map(x=>x.vendor||x))}</>;
    if (screen === 'profile') return <div className="customer-profile-grid"><Card className="portal-form-card"><Title level={3}>Your profile</Title><Text type="secondary">Update your details and upload a profile photo. Your mobile number is read-only.</Text>{current.profilePhoto&&<ImageBox src={current.profilePhoto} alt="Current profile photo" className="customer-profile-photo"/>}<Form form={profileForm} layout="vertical" onFinish={saveCustomerProfile} className="customer-profile-form"><Form.Item label="Name" name="name"><Input size="large" autoComplete="name"/></Form.Item><Form.Item label="Email" name="email" rules={[{type:'email',message:'Enter a valid email address'}]}><Input size="large" type="email" autoComplete="email"/></Form.Item><Form.Item label="Mobile number"><Input size="large" value={current.phone||user?.phone||''} disabled/></Form.Item><Form.Item label="Gender" name="gender"><Select size="large" allowClear placeholder="Select gender" options={[{label:'Female',value:'Female'},{label:'Male',value:'Male'},{label:'Other',value:'Other'}]}/></Form.Item><Form.Item label="Date of birth" name="dateOfBirth"><Input size="large" type="date"/></Form.Item><Form.Item label="Profile photo"><Upload accept="image/jpeg,image/png,image/webp" maxCount={1} beforeUpload={file=>{setFiles(old=>({...old,profilePhoto:file}));return false;}} onRemove={()=>{setFiles(old=>({...old,profilePhoto:null}));return true;}}><Button icon={<UploadOutlined/>}>Choose image</Button></Upload></Form.Item><Button type="primary" htmlType="submit">Save profile</Button></Form></Card><Card className="portal-form-card email-verification-card"><Title level={3}>Email verification</Title><Alert showIcon type={current.isEmailVerified?'success':'warning'} message={current.isEmailVerified?'Email verified':'Email not verified'} description={current.email?current.email:'Add and save an email address in your profile first.'}/><Button className="email-otp-request" disabled={!current.email||current.isEmailVerified} loading={emailOtpLoading} onClick={requestCustomerEmailOtp}>Send verification code</Button>{emailOtpRequested&&!current.isEmailVerified&&<Form form={emailOtpForm} layout="vertical" onFinish={verifyCustomerEmailOtp} className="email-otp-form"><Form.Item name="email" label="Email address"><Input size="large" disabled/></Form.Item><Form.Item name="otp" label="Verification code" rules={[{required:true,message:'Enter the code from your email'},{pattern:/^\d{6}$/,message:'Enter the 6-digit code'}]}><Input size="large" inputMode="numeric" maxLength={6} placeholder="6-digit code" autoComplete="one-time-code"/></Form.Item><Button type="primary" htmlType="submit" loading={emailOtpLoading}>Verify email</Button></Form>}</Card></div>;
    if (screen.startsWith('content:')) return <Card><Title level={3}>{pageTitle}</Title>{(current.sections||[]).length ? <List dataSource={current.sections} renderItem={section=><List.Item><div><Title level={4}>{section.heading}</Title><Paragraph>{section.description}</Paragraph></div></List.Item>}/> : <Empty description="Content has not been configured by Admin"/>}</Card>;
    return <Empty/>;
  };

  const vendorFilesForm = (values, keys) => { const form=new FormData(); Object.entries(values).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=='')form.append(k,Array.isArray(v)?v.join(','):String(v));}); keys.forEach(k=>{if(files[k]) form.append(k,files[k]);}); return form; };
  const submitVendorProfile = async (values) => {
    const categoryType = user?.role === 'shopOwner' ? 'shop' : 'service';
    const allowedCategory = (data.categories?.categories || []).some(category => category.name === values.mainCategory && category.categoryType === categoryType && category.isActive !== false);
    if (!allowedCategory) { toast.error('Select an active category created by Admin from the category list.'); return; }
    const form=vendorFilesForm(values,['profilePhoto','businessLogo','businessCoverImage','aadhaarFrontImage','aadhaarBackImage']);
    let result;
    if(data.profile?._id || data.profile?.id) result=await mutate('/vendor/profile','PUT',form,'Business profile updated',true);
    else result=await mutate('/vendor/register','POST',form,'Business registration submitted for admin verification',true);
    if(result){setFiles({});setScreen('profile');}
  };
  const renderVendor = () => {
    const current=data[screen]||{};
    if(screen==='dashboard') return <><Title level={3}>Business overview</Title><Row gutter={[14,14]}>{[['Profile views',current.profileViews],['Total leads',current.totalLeads],['New leads',current.newLeads],['Listings',current.totalListings]].map(([label,value])=><Col xs={12} md={6} key={label}><Card><Statistic title={label} value={value||0}/></Card></Col>)}</Row><Card className="portal-section"><Space direction="vertical"><Title level={4}>Quick start</Title><Text>Complete your business profile, submit verification, then add products or services.</Text><Space wrap><Button type="primary" onClick={()=>setScreen('profile')}>Manage business</Button><Button onClick={()=>setScreen('listings')}>Open listings</Button><Button onClick={()=>setScreen('leads')}>View leads</Button></Space></Space></Card></>;
    if(screen==='profile') return <Card className="portal-form-card"><div className="section-head"><div><Title level={3}>Business profile</Title><Text type="secondary">Status: {current.verificationStatus||'Not registered'} · complete required fields to submit for verification.</Text></div></div>{current.businessLogo&&<ImageBox src={current.businessLogo} className="profile-preview"/>}<Form form={vendorForm} layout="vertical" onFinish={submitVendorProfile} initialValues={{role:user?.role,city:'Jaipur',state:'Rajasthan',latitude:26.958695,longitude:75.690729,...current}}><Row gutter={14}><Col xs={24} md={12}><Form.Item name="fullName" label="Owner name" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="businessName" label="Business name" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="mainCategory" label="Category" rules={[{required:true}]}><Select showSearch options={(data.categories?.categories||[]).map(c=>({label:c.name,value:c.name}))} placeholder="Select an admin category" /></Form.Item></Col><Col xs={24} md={12}><Form.Item name="role" label="Business type"><Select options={[{label:'Service provider',value:'serviceProvider'},{label:'Shop owner',value:'shopOwner'}]} disabled/></Form.Item></Col><Col xs={24}><Form.Item name="businessDescription" label="Business description" rules={[{required:true}]}><Input.TextArea rows={3}/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="address" label="Address" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="area" label="Area / locality" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={8}><Form.Item name="city" label="City" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={8}><Form.Item name="state" label="State" rules={[{required:true}]}><Input/></Form.Item></Col><Col xs={24} md={8}><Form.Item name="pinCode" label="PIN code" rules={[{required:true}]}><Input maxLength={6}/></Form.Item></Col><Col xs={12} md={6}><Form.Item name="latitude" label="Latitude"><InputNumber className="full-width"/></Form.Item></Col><Col xs={12} md={6}><Form.Item name="longitude" label="Longitude"><InputNumber className="full-width"/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="email" label="Email"><Input/></Form.Item></Col><Col xs={24} md={12}><Form.Item name="whatsappNumber" label="WhatsApp"><Input/></Form.Item></Col></Row>{!(current._id||current.id)&&<><Form.Item name="aadhaarNumber" label="Test Aadhaar number" rules={[{required:true,pattern:/^\d{12}$/,message:'Enter 12 digits'}]}><Input.Password maxLength={12}/></Form.Item><Form.Item name="nameAsPerAadhaar" label="Name on identity document"><Input/></Form.Item><Form.Item name="aadhaarConsent" valuePropName="checked" rules={[{validator:(_,v)=>v?Promise.resolve():Promise.reject(new Error('Consent is required'))}]}><Checkbox>I consent to submit these test identity documents for verification.</Checkbox></Form.Item></>}<Row gutter={12}>{((current._id||current.id)?['profilePhoto','businessLogo','businessCoverImage']:['profilePhoto','businessLogo','businessCoverImage','aadhaarFrontImage','aadhaarBackImage']).map(k=><Col xs={12} md={8} key={k}><Form.Item label={k.replaceAll(/([A-Z])/g,' $1')}><Upload accept="image/jpeg,image/png,image/webp" listType="picture" maxCount={1} beforeUpload={f=>{setFiles(old=>({...old,[k]:f}));return false}} onRemove={()=>setFiles(old=>({...old,[k]:null}))}><Button icon={<UploadOutlined/>}>Choose image</Button></Upload></Form.Item></Col>)}</Row><Button type="primary" htmlType="submit">{(current._id||current.id)?'Save profile':'Submit for verification'}</Button></Form></Card>;
    if(screen==='listings') return <><div className="section-head"><div><Title level={3}>Products & services</Title><Text type="secondary">Add clear images so your products display correctly.</Text></div><Button type="primary" icon={<PlusOutlined/>} onClick={()=>Modal.confirm({title:'Create a listing', icon:null, content:<Form form={listingForm} layout="vertical"><Form.Item name="listingType" label="Type" rules={[{required:true}]}><Select options={['product','service','food'].map(x=>({value:x,label:x}))}/></Form.Item><Form.Item name="name" label="Name" rules={[{required:true}]}><Input/></Form.Item><Form.Item name="category" label="Category" rules={[{required:true}]}><Input/></Form.Item><Form.Item name="description" label="Description"><Input.TextArea/></Form.Item><Row gutter={10}><Col span={12}><Form.Item name="price" label="Price"><InputNumber className="full-width" min={0}/></Form.Item></Col><Col span={12}><Form.Item name="unit" label="Unit"><Input placeholder="per visit / piece"/></Form.Item></Col></Row><Form.Item label="Listing photos (required)"><Upload accept="image/jpeg,image/png,image/webp" multiple maxCount={10} listType="picture" beforeUpload={f=>{const next=[...listingImagesRef.current,f];listingImagesRef.current=next;setFiles(old=>({...old,listingImages:next}));return false}} onRemove={f=>{const next=listingImagesRef.current.filter(x=>x.uid!==f.uid);listingImagesRef.current=next;setFiles(old=>({...old,listingImages:next}));}}><Button icon={<UploadOutlined/>}>Select images</Button></Upload></Form.Item><Button type="primary" onClick={async()=>{try{const v=await listingForm.validateFields();if(!listingImagesRef.current.length){toast.error('At least one image is required');return;}const fd=new FormData();Object.entries(v).forEach(([k,x])=>x!=null&&fd.append(k,String(x)));listingImagesRef.current.forEach(f=>fd.append('images',f));const r=await mutate('/vendor/listings','POST',fd,'Listing created',true);if(r){listingImagesRef.current=[];setFiles(old=>({...old,listingImages:[]}));Modal.destroyAll();}}catch{}}}>Create listing</Button></Form>, okButtonProps:{style:{display:'none'}}, cancelText:'Close', onCancel:()=>{listingForm.resetFields();listingImagesRef.current=[];setFiles(old=>({...old,listingImages:[]}));}})}>Add listing</Button></div>{current.listings?.length?<Row gutter={[14,14]}>{current.listings.map(x=><Col xs={24} sm={12} lg={8} key={x._id}><Card cover={<ImageBox src={x.images?.[0]} alt={x.name}/>}><Title level={5}>{x.name}</Title><Text>{x.category} · ₹{x.price??'—'}</Text><p><Tag>{x.listingType}</Tag><Tag color={x.isActive?'green':'default'}>{x.isActive?'Active':'Pending verification'}</Tag></p><Button danger size="small" onClick={()=>mutate(`/vendor/listings/${x._id}`,'DELETE',undefined,'Listing deleted')}>Delete</Button></Card></Col>)}</Row>:<Empty description="No listings yet. Add your first product or service."/>}</>;
    if(screen==='jobs') return <>
      <div className="section-head"><div><Title level={3}>Job posts</Title><Text type="secondary">Publish openings and keep their details current.</Text></div><Button type="primary" icon={<PlusOutlined/>} onClick={()=>openJobForm()}>Create job</Button></div>
      {current.jobs?.length ? <Row gutter={[14,14]}>{current.jobs.map(job=><Col xs={24} sm={12} xl={8} key={job._id}><Card className="vendor-job-card" cover={<ImageBox src={job.image} alt={job.postName}/>} actions={[<Button type="link" onClick={()=>openJobForm(job)}>Edit</Button>,<Popconfirm title="Delete this job post?" description="This removes it from your dashboard and customer search." okText="Delete" okButtonProps={{danger:true}} onConfirm={()=>mutate(`/vendor/jobs/${job._id}`,'DELETE',undefined,'Job deleted')}><Button type="link" danger>Delete</Button></Popconfirm>]}><div className="job-card-top"><Tag color="blue">{job.postType?.name||'Post type'}</Tag><Tag color={job.isActive?'green':'default'}>{job.isActive?'Active':'Paused'}</Tag></div><Title level={4}>{job.postName}</Title><Text strong>{job.salaryRange||'Salary not specified'}</Text><Paragraph ellipsis={{rows:3}}>{job.description}</Paragraph><Text type="secondary">Valid until {job.validTill?new Date(job.validTill).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—'}</Text></Card></Col>)}</Row> : <Empty description="No jobs posted yet"><Button type="primary" onClick={()=>openJobForm()}>Create your first job post</Button></Empty>}
      <Alert className="job-validation-note" type="info" showIcon message="To publish jobs, your vendor profile must be active and verified. Add a job image, choose an active post type, and set a future validity date."/>
    </>;
    if(screen==='leads') return <><Title level={3}>Customer leads</Title>{current.leads?.length?<List className="address-list" dataSource={current.leads} renderItem={lead=><List.Item actions={[<Select key="s" value={lead.status} style={{width:140}} onChange={status=>mutate(`/vendor/leads/${lead._id}/status`,'PATCH',{status},'Lead status updated')} options={['contacted','completed','cancelled'].map(x=>({value:x,label:x}))}/>]}><List.Item.Meta title={`${lead.customer?.name||lead.customer?.phone||'Customer'} · ${lead.contactType}`} description={`${lead.message||'Customer requested to contact you'} · ${new Date(lead.createdAt).toLocaleString()}`}/></List.Item>}/>:<Empty description="New calls and enquiries will appear here"/>}</>;
    return <Empty/>;
  };


  return <Layout className="portal-shell">{holder}<aside className="portal-side"><div className="side-title"><span className="portal-brand-mark">FM</span><span><b>{vendorMode?'Business workspace':'Customer app'}</b><small>{user?.name||user?.phone}</small></span></div><nav>{nav.map(([id,label])=><button className={screen===id?'active':''} key={id} onClick={()=>{if(id==='jobs')setJobPage(1);setScreen(id);}}>{id==='home'?<HomeOutlined/>:id==='profile'?<UserOutlined/>:id==='addresses'?<EnvironmentOutlined/>:id==='listings'?<ShopOutlined/>:<span className="nav-dot"/>}<span>{label}</span></button>)}</nav><div className="side-bottom"><Button block onClick={logout}>Sign out</Button></div></aside><Content className="portal-main"><header className="portal-pagebar"><div><Text className="portal-eyebrow">{vendorMode?'VENDOR PORTAL':'USER PORTAL'}</Text><Title level={2}>{pageTitle}</Title></div><Space><Button onClick={()=>load(screen)} icon={<ReloadOutlined/>}>Refresh</Button><Avatar icon={<UserOutlined/>}>{user?.name?.[0]}</Avatar></Space></header>{error&&<Alert className="portal-error" type="error" showIcon message={error} action={<Button size="small" onClick={()=>load(screen)}>Retry</Button>}/>}<Spin spinning={loading&&!data[screen]}>{vendorMode?renderVendor():renderUser()}</Spin><footer className="portal-footer">FixingMitra API testing workspace · Images use a built-in fallback when unavailable</footer></Content>{selectedBusiness&&<Modal open title={selectedBusiness.vendor?.businessName||'Business details'} width={780} footer={null} onCancel={()=>setSelectedBusiness(null)}><ImageBox src={selectedBusiness.vendor?.businessCoverImage||selectedBusiness.vendor?.businessLogo} className="detail-cover" alt="Business cover"/><Descriptions column={{xs:1,sm:2}} className="detail-description"><Descriptions.Item label="Category">{selectedBusiness.vendor?.mainCategory}</Descriptions.Item><Descriptions.Item label="Rating">{selectedBusiness.stats?.averageRating||0} / 5</Descriptions.Item><Descriptions.Item label="Location">{selectedBusiness.vendor?.address}, {selectedBusiness.vendor?.city}</Descriptions.Item><Descriptions.Item label="Status">{selectedBusiness.vendor?.isAvailable?'Available':'Check with business'}</Descriptions.Item></Descriptions><Paragraph>{selectedBusiness.vendor?.businessDescription}</Paragraph><Space wrap><Button icon={selectedBusiness.isFavorite?<HeartFilled/>:<HeartFilled/>} onClick={()=>mutate(`/customer/favorites${selectedBusiness.isFavorite?`/${selectedBusiness.vendor?._id}`:''}`,selectedBusiness.isFavorite?'DELETE':'POST',selectedBusiness.isFavorite?undefined:{vendorId:selectedBusiness.vendor?._id},selectedBusiness.isFavorite?'Removed from favorites':'Added to favorites')}>{selectedBusiness.isFavorite?'Unsave':'Save business'}</Button><Button onClick={()=>mutate('/contact-events','POST',{vendorId:selectedBusiness.vendor?._id,contactType:'call',sourceScreen:'user_portal'},'Contact activity recorded')}>Record call</Button><Button onClick={()=>reviewForm.resetFields()}>Review</Button></Space><Form form={reviewForm} layout="inline" onFinish={v=>mutate('/reviews','POST',{...v,vendorId:selectedBusiness.vendor?._id},'Review submitted')}><Form.Item name="rating" rules={[{required:true}]}><Rate allowHalf/></Form.Item><Form.Item name="comment"><Input placeholder="Write a review"/></Form.Item><Button htmlType="submit">Submit review</Button></Form><Title level={4}>Products & services</Title>{selectedBusiness.listings?.length?<Row gutter={[12,12]}>{selectedBusiness.listings.map(x=><Col xs={24} sm={12} key={x._id}><Card size="small" cover={<ImageBox src={x.images?.[0]} alt={x.name}/>}><b>{x.name}</b><p>{x.description}</p><Tag>₹{x.price??'—'}</Tag></Card></Col>)}</Row>:<Empty description="No active listings yet"/>}</Modal>}{selectedJob && <CustomerJobDetails job={selectedJob} onClose={()=>setSelectedJob(null)} contacts={jobContacts}/>}<VendorJobEditor open={jobModal} onClose={()=>{setJobModal(false);setEditingJob(null);setJobImage(null);jobForm.resetFields();}} onSave={saveJob} form={jobForm} postTypes={data.jobPostTypes||[]} job={editingJob} image={jobImage} setImage={setJobImage} loading={loading}/></Layout>;
}
