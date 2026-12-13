import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Badge, Button, Card, Col, Empty, Form, Image, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Spin, Statistic, Switch, Table, Tag, Typography, Upload, message } from 'antd';
import { AppstoreOutlined, CheckOutlined, ClockCircleOutlined, DeleteOutlined, EditOutlined, FileTextOutlined, MenuOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, ShopOutlined, StarFilled, TeamOutlined, UploadOutlined } from '@ant-design/icons';
import './admin-portal.css';

const { Title, Text } = Typography;
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const sections = ['about-us', 'privacy-policy', 'terms-and-conditions'];
const titles = { overview: ['Admin overview', 'Marketplace activity and quick actions.'], vendors: ['Vendors', 'Create businesses, approve applications, and add listings.'], users: ['Users', 'Create and review user accounts.'], listings: ['Products & services', 'Manage vendor listings and images.'], leads: ['Leads', 'Review customer contact activity.'], reviews: ['Reviews', 'Moderate customer feedback.'], categories: ['Categories', 'Create and manage service and shop categories.'], 'job-post-types': ['Job post types', 'Manage the job types vendors can use when publishing openings.'], banners: ['Home banners', 'Configure banner images and destinations.'], content: ['App content', 'Edit About Us, Privacy Policy and Terms sections.'] };

async function adminApi(path, key, options = {}) {
  const headers = { 'x-admin-api-key': key, ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok || result?.success === false) throw new Error(result?.error?.message || `Request failed (${response.status})`);
  return result?.data ?? result;
}
const initials = (s = '') => s.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || 'FM';
const img = (src, alt, cls = '') => src ? <Image className={cls} src={src.startsWith('/') ? `${API.replace(/\/api\/v1\/?$/, '')}${src}` : src} alt={alt} fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='120'%3E%3Crect width='100%25' height='100%25' fill='%23eef2f8'/%3E%3Ctext x='50%25' y='55%25' text-anchor='middle' fill='%237a8ca8' font-size='14' font-family='Arial'%3EFixingMitra%3C/text%3E%3C/svg%3E" /> : <div className={`image-placeholder ${cls}`}><AppstoreOutlined /><span>No image</span></div>;
const fileItem = (file) => file ? [{ uid: file.uid || file.name, name: file.name, status: 'done' }] : [];

const NAV = [
  ['overview', 'Overview', <AppstoreOutlined />], ['vendors', 'Vendors', <ShopOutlined />], ['users', 'Users', <TeamOutlined />],
  ['listings', 'Products & services', <AppstoreOutlined />], ['leads', 'Leads', <ClockCircleOutlined />], ['reviews', 'Reviews', <StarFilled />],
  ['categories', 'Categories', <AppstoreOutlined />], ['job-post-types', 'Job post types', <CheckOutlined />], ['banners', 'Banners', <AppstoreOutlined />], ['content', 'About / Policy / Terms', <FileTextOutlined />]
];

export default function AdminPortal() {
  const [key, setKey] = useState('');
  const [page, setPage] = useState('overview');
  const [contentType, setContentType] = useState('about-us');
  const [data, setData] = useState({});
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [mobileNav, setMobileNav] = useState(false);
  const [modal, setModal] = useState('');
  const [listingVendor, setListingVendor] = useState(null);
  const [editingPostType, setEditingPostType] = useState(null);
  const [vendorFiles, setVendorFiles] = useState({});
  const [listingFiles, setListingFiles] = useState([]);
  const [categoryImage, setCategoryImage] = useState(null);
  const [bannerImage, setBannerImage] = useState(null);
  const [toast, toastHolder] = message.useMessage();
  const [userForm] = Form.useForm();
  const [vendorForm] = Form.useForm();
  const [listingForm] = Form.useForm();
  const [categoryForm] = Form.useForm();
  const [bannerForm] = Form.useForm();
  const [contentForm] = Form.useForm();
  const [postTypeForm] = Form.useForm();

  const load = useCallback(async (target = page, activeKey = key) => {
    if (!activeKey) return;
    setLoading(true); setError('');
    try {
      if (target === 'overview') { const result = await adminApi('/admin/dashboard', activeKey); setStats(result); setData(old => ({ ...old, recentVendors: result.recentVendors || [] })); }
      else if (target === 'content') {
        const result = await adminApi(`/admin/content/${contentType}`, activeKey);
        setData(old => ({ ...old, content: result.sections || [] })); contentForm.setFieldsValue({ sections: result.sections || [] });
      } else {
        const params = new URLSearchParams({ page: '1', limit: '100' });
        if (search.trim()) params.set('search', search.trim());
        if (target === 'vendors' && filter !== 'all') params.set('status', filter);
        if (target === 'reviews' && filter !== 'all') params.set('visible', filter);
        const endpoint = target === 'job-post-types' ? `/admin/job-post-types?active=all&${params}` : `/admin/${target}?${params}`;
        const result = await adminApi(endpoint, activeKey);
        const values = target === 'job-post-types' ? result.postTypes || [] : result[target] || result.items || result.banners || [];
        setData(old => ({ ...old, [target]: values }));
      }
    } catch (e) { setError(e.message); if (/admin access|key is invalid/i.test(e.message)) setKey(''); }
    finally { setLoading(false); }
  }, [key, page, contentType, search, filter, contentForm]);

  useEffect(() => { if (key) load(page, key); }, [key, page, contentType]);
  useEffect(() => { if (!key) return; const timer = setTimeout(() => load(page, key), 350); return () => clearTimeout(timer); }, [search, filter]);

  const mutate = async (path, method, body, done) => {
    try { await adminApi(path, key, { method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) }); toast.success(done); await load(page); await load('overview'); return true; }
    catch (e) { toast.error(e.message); return false; }
  };

  const createUser = async (values) => { if (await mutate('/admin/users', 'POST', values, 'User account created')) { setModal(''); userForm.resetFields(); } };
  const createVendor = async (values) => {
    const form = new FormData(); Object.entries(values).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, String(v)));
    Object.entries(vendorFiles).forEach(([k, f]) => f && form.append(k, f));
    if (await mutate('/admin/vendors', 'POST', form, 'Vendor created. Review and approve it before publishing listings.')) { setModal(''); vendorForm.resetFields(); setVendorFiles({}); }
  };
  const createListing = async (values) => {
    if (!listingFiles.length) { toast.error('Add at least one listing image'); return; }
    const form = new FormData(); Object.entries(values).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, String(v)));
    listingFiles.forEach(file => form.append('images', file));
    if (await mutate(`/admin/vendors/${listingVendor._id}/listings`, 'POST', form, 'Listing created')) { setModal(''); listingForm.resetFields(); setListingFiles([]); setListingVendor(null); }
  };
  const createCategory = async (values) => {
    const form = new FormData(); Object.entries(values).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, String(v)));
    if (categoryImage) form.append('image', categoryImage);
    if (await mutate('/admin/categories', 'POST', form, 'Category created')) { setModal(''); categoryForm.resetFields(); setCategoryImage(null); }
  };
  const editPostType = (postType = null) => {
    setEditingPostType(postType);
    postTypeForm.resetFields();
    if (postType) postTypeForm.setFieldsValue({ name: postType.name, description: postType.description || '' });
    setModal('jobPostType');
  };
  const savePostType = async (values) => {
    const path = editingPostType ? `/admin/job-post-types/${editingPostType._id}` : '/admin/job-post-types';
    const method = editingPostType ? 'PATCH' : 'POST';
    if (await mutate(path, method, values, editingPostType ? 'Job post type updated' : 'Job post type created')) {
      setModal(''); setEditingPostType(null); postTypeForm.resetFields();
    }
  };
  const createBanner = async (values) => {
    if (!bannerImage) { toast.error('Choose a banner image first'); return; }
    const form = new FormData(); Object.entries(values).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, String(v)));
    form.append('image', bannerImage);
    if (await mutate('/admin/banners', 'POST', form, 'Banner created')) { setModal(''); bannerForm.resetFields(); setBannerImage(null); }
  };
  const saveContent = async (values) => { await mutate(`/admin/content/${contentType}`, 'PUT', { sections: values.sections || [] }, `${titles[contentType]?.[0] || contentType} updated`); };

  const rows = data[page] || [];
  const columns = useMemo(() => {
    if (page === 'vendors') return [
      { title: 'BUSINESS', key: 'business', render: (_, r) => <div className="table-person">{r.businessLogo || r.businessCoverImage ? img(r.businessLogo || r.businessCoverImage, r.businessName, 'table-image') : <Avatar>{initials(r.businessName)}</Avatar>}<span><b>{r.businessName}</b><small>{r.fullName} · {r.mainCategory}</small></span></div> },
      { title: 'PHONE', dataIndex: 'mobileNumber', key: 'phone', responsive: ['md'] },
      { title: 'LOCATION', key: 'location', responsive: ['lg'], render: (_, r) => [r.city, r.state].filter(Boolean).join(', ') },
      { title: 'STATUS', dataIndex: 'verificationStatus', key: 'status', render: v => <Tag color={v === 'approved' ? 'green' : v === 'rejected' ? 'red' : 'gold'}>{v || 'pending'}</Tag> },
      { title: 'ACTIONS', key: 'action', render: (_, r) => <Space wrap>{r.verificationStatus !== 'approved' && <Button size="small" type="primary" onClick={() => mutate(`/admin/vendors/${r._id}/verify`, 'PATCH', { status: 'approved' }, 'Vendor approved')}>Approve</Button>}<Button size="small" onClick={() => { setListingVendor(r); setModal('listing'); }}>Add listing</Button></Space> }
    ];
    if (page === 'users') return [
      { title: 'USER', key: 'user', render: (_, r) => <div className="table-person"><Avatar>{initials(r.name || r.phone)}</Avatar><span><b>{r.name || 'New account'}</b><small>{r.email || r.phone}</small></span></div> },
      { title: 'PHONE', dataIndex: 'phone', key: 'phone' }, { title: 'ROLE', dataIndex: 'role', key: 'role', render: v => <Tag>{v || 'not selected'}</Tag> },
      { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag color={v === false ? 'red' : 'green'}>{v === false ? 'inactive' : 'active'}</Tag> }
    ];
    if (page === 'categories') return [
      { title: 'CATEGORY', key: 'category', render: (_, r) => <div className="table-person">{img(r.image, r.name, 'table-image')}<span><b>{r.name}</b><small>{r.groupName || 'Other'} · {r.categoryType}</small></span></div> },
      { title: 'SLUG', dataIndex: 'slug', key: 'slug', responsive: ['md'] }, { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag> },
      { title: '', key: 'action', render: (_, r) => <Button size="small" onClick={() => mutate(`/admin/categories/${r._id}`, 'PATCH', { isActive: !r.isActive }, 'Category status updated')}>{r.isActive ? 'Deactivate' : 'Activate'}</Button> }
    ];
    if (page === 'job-post-types') return [
      { title: 'POST TYPE', key: 'type', render: (_, r) => <div className="table-person"><Avatar>{initials(r.name)}</Avatar><span><b>{r.name}</b><small>{r.description || r.slug}</small></span></div> },
      { title: 'SLUG', dataIndex: 'slug', key: 'slug', responsive: ['md'] },
      { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag color={v ? 'green' : 'default'}>{v ? 'Available to vendors' : 'Inactive'}</Tag> },
      { title: 'ACTIONS', key: 'action', render: (_, r) => <Space wrap><Button size="small" icon={<EditOutlined />} onClick={() => editPostType(r)}>Edit</Button>{r.isActive ? <Popconfirm title="Deactivate this post type?" description="Vendors can no longer select it for new jobs." onConfirm={() => mutate(`/admin/job-post-types/${r._id}`, 'DELETE', undefined, 'Post type deactivated')}><Button size="small" danger>Deactivate</Button></Popconfirm> : <Button size="small" onClick={() => mutate(`/admin/job-post-types/${r._id}`, 'PATCH', { isActive: true }, 'Post type activated')}>Activate</Button>}</Space> }
    ];
    if (page === 'listings') return [
      { title: 'LISTING', key: 'listing', render: (_, r) => <div className="table-person">{r.images?.[0] ? img(r.images[0], r.name, 'table-image') : <Avatar icon={<AppstoreOutlined />} />}<span><b>{r.name}</b><small>{r.vendorName} · {r.category}</small></span></div> },
      { title: 'TYPE', dataIndex: 'listingType', key: 'type', render: v => <Tag>{v}</Tag> }, { title: 'PRICE', dataIndex: 'price', key: 'price', render: v => v == null ? '—' : `₹${v}` },
      { title: 'STATUS', dataIndex: 'isActive', key: 'status', render: v => <Tag color={v ? 'green' : 'default'}>{v ? 'Published' : 'Paused'}</Tag> },
      { title: '', key: 'actions', render: (_, r) => <Space><Button size="small" onClick={() => mutate(`/admin/listings/${r._id}`, 'PATCH', { isActive: !r.isActive }, 'Listing status updated')}>{r.isActive ? 'Pause' : 'Publish'}</Button><Popconfirm title="Delete this listing?" onConfirm={() => mutate(`/admin/listings/${r._id}`, 'DELETE', undefined, 'Listing removed')}><Button danger size="small" icon={<DeleteOutlined />} /></Popconfirm></Space> }
    ];
    if (page === 'reviews') return [
      { title: 'REVIEW', key: 'review', render: (_, r) => <div><b>{r.customer?.name || r.customer?.phone || 'Customer'}</b><small className="table-subline">{r.vendor?.businessName || 'Business'} · <StarFilled className="gold-star" /> {r.rating}</small><Text>{r.comment || 'No comment'}</Text></div> },
      { title: 'VISIBLE', dataIndex: 'isVisible', key: 'visible', render: v => <Tag color={v === false ? 'default' : 'green'}>{v === false ? 'Hidden' : 'Visible'}</Tag> },
      { title: '', key: 'action', render: (_, r) => <Button size="small" onClick={() => mutate(`/admin/reviews/${r._id}`, 'PATCH', { isVisible: r.isVisible === false }, 'Review updated')}>{r.isVisible === false ? 'Show' : 'Hide'}</Button> }
    ];
    if (page === 'leads') return [
      { title: 'CUSTOMER', key: 'customer', render: (_, r) => <span>{r.customer?.name || r.customer?.phone || 'Guest'}</span> },
      { title: 'BUSINESS', key: 'vendor', render: (_, r) => r.vendor?.businessName || '—' }, { title: 'TYPE', dataIndex: 'contactType', key: 'type' },
      { title: 'STATUS', dataIndex: 'status', key: 'status', render: v => <Tag>{v}</Tag> }, { title: 'DATE', dataIndex: 'createdAt', key: 'date', render: v => v ? new Date(v).toLocaleString() : '—' }
    ];
    return [
      { title: 'BANNER', key: 'banner', render: (_, r) => <div className="table-person">{img(r.image, r.title, 'table-image')}<span><b>{r.title}</b><small>{r.description}</small></span></div> },
      { title: 'DESTINATION', key: 'destination', render: (_, r) => <Tag>{r.navigationType}: {r.navigationTarget}</Tag> },
      { title: 'ORDER', dataIndex: 'sortOrder', key: 'order' },
      { title: '', key: 'action', render: (_, r) => <Space><Button size="small" onClick={() => mutate(`/admin/banners/${r._id}`, 'PATCH', { isActive: !r.isActive }, 'Banner status updated')}>{r.isActive ? 'Deactivate' : 'Activate'}</Button><Popconfirm title="Delete banner?" onConfirm={() => mutate(`/admin/banners/${r._id}`, 'DELETE', undefined, 'Banner deleted')}><Button danger size="small" icon={<DeleteOutlined />} /></Popconfirm></Space> }
    ];
  }, [page, key, postTypeForm]);

  const selectedPage = titles[page] || titles.overview;
  const loadView = <div className="admin-view">
    {!key ? <AdminLogin onLogin={async (v) => { setKey(v.key); await load('overview', v.key); }} loading={loading} error={error} /> : <>
      {mobileNav && <button aria-label="Close admin navigation" className="admin-nav-overlay" onClick={() => setMobileNav(false)} />}
      <div className={`admin-sidebar ${mobileNav ? 'mobile-open' : ''}`}><div className="admin-sidebar-title"><span className="portal-brand-mark">FM</span><span>MANAGEMENT</span></div>{NAV.map(([id, label, icon]) => <button key={id} className={`admin-nav ${page === id ? 'selected' : ''}`} onClick={() => { setPage(id); setSearch(''); setFilter('all'); setMobileNav(false); }}><span>{icon}</span>{label}</button>)}<div className="admin-sidebar-bottom"><Badge status="success" text="Connected" /><Button type="text" onClick={() => { setKey(''); setData({}); }}>Sign out admin</Button></div></div>
      <div className="admin-main"><div className="admin-heading"><div className="admin-heading-title"><Button className="admin-menu-button" aria-label="Open admin navigation" icon={<MenuOutlined />} onClick={() => setMobileNav(true)} /><div><Text className="eyebrow">ADMIN CONTROL CENTER</Text><Title level={2}>{selectedPage[0]}</Title><Text type="secondary">{selectedPage[1]}</Text></div></div><Space wrap><Button icon={<ReloadOutlined />} onClick={() => load(page)}>Refresh</Button>{page === 'users' && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal('user')}>Create user</Button>}{page === 'vendors' && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal('vendor')}>Create vendor</Button>}{page === 'categories' && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal('category')}>Add category</Button>}{page === 'job-post-types' && <Button type="primary" icon={<PlusOutlined />} onClick={() => editPostType()}>Add post type</Button>}{page === 'banners' && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal('banner')}>Add banner</Button>}</Space></div>
        {error && <Alert type="error" showIcon message={error} action={<Button size="small" onClick={() => load(page)}>Retry</Button>} className="admin-page-alert" />}
        {page === 'overview' ? <Overview stats={stats} vendors={data.recentVendors || []} loading={loading} onNavigate={setPage} /> : page === 'content' ? <ContentEditor key={contentType} type={contentType} setType={setContentType} form={contentForm} loading={loading} onSave={saveContent} /> : <Card className="admin-table-card" bordered={false}>
          <div className="admin-table-toolbar"><div><b>{selectedPage[0]}</b><Text type="secondary">{rows.length} records loaded</Text></div><Space wrap>{['vendors','users','listings','job-post-types'].includes(page) && <Input allowClear prefix={<SearchOutlined />} placeholder={`Search ${page === 'job-post-types' ? 'post types' : page}`} value={search} onChange={e => setSearch(e.target.value)} className="admin-search" />}{page === 'vendors' && <Select value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All statuses' }, ...['pending','approved','rejected'].map(v => ({ value: v, label: v }))]} />}{page === 'reviews' && <Select value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All reviews' }, { value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }]} />}</Space></div>
          <Table rowKey="_id" dataSource={rows} columns={columns} loading={loading} scroll={{ x: 720 }} pagination={{ pageSize: 8, showSizeChanger: false }} locale={{ emptyText: <Empty description={`No ${page} yet`} /> }} />
        </Card>}
      </div>
      <AdminModals modal={modal} setModal={setModal} keyValue={key} toast={toast} load={load} listingVendor={listingVendor} userForm={userForm} vendorForm={vendorForm} listingForm={listingForm} categoryForm={categoryForm} bannerForm={bannerForm} postTypeForm={postTypeForm} editingPostType={editingPostType} vendorFiles={vendorFiles} setVendorFiles={setVendorFiles} listingFiles={listingFiles} setListingFiles={setListingFiles} categoryImage={categoryImage} setCategoryImage={setCategoryImage} bannerImage={bannerImage} setBannerImage={setBannerImage} onCreateUser={createUser} onCreateVendor={createVendor} onCreateListing={createListing} onCreateCategory={createCategory} onCreateBanner={createBanner} onSavePostType={savePostType} />
    </>}
    {toastHolder}
  </div>;

  return loadView;
}

function AdminLogin({ onLogin, loading, error }) {
  return <div className="admin-login"><Card className="admin-login-card"><div className="portal-brand-mark">FM</div><Tag color="blue">ADMIN</Tag><Title level={2}>Admin sign in</Title><Text type="secondary">Use the ADMIN_API_KEY configured on your server.</Text>{error && <Alert type="error" showIcon message={error} className="login-error" />}<Form layout="vertical" onFinish={onLogin}><Form.Item label="Admin API key" name="key" rules={[{ required: true }]}><Input.Password size="large" autoComplete="current-password" /></Form.Item><Button type="primary" size="large" block htmlType="submit" loading={loading}>Open admin</Button></Form></Card></div>;
}

function Overview({ stats, vendors, loading, onNavigate }) {
  return <><Row gutter={[16,16]} className="admin-stat-row">{[['Customers',stats?.totalCustomers,<TeamOutlined />],['Vendors',stats?.totalVendors,<ShopOutlined />],['Pending vendors',stats?.pendingVendors,<ClockCircleOutlined />],['Reviews',stats?.totalReviews,<StarFilled />]].map(([title,value,icon])=><Col xs={24} sm={12} xl={6} key={title}><Card className="admin-stat-card" loading={loading && !stats}><Text type="secondary">{icon} {title}</Text><Statistic value={value || 0} /></Card></Col>)}</Row><Card className="admin-table-card" title="Recent vendors" extra={<Button type="link" onClick={()=>onNavigate('vendors')}>Manage vendors →</Button>}><Table rowKey="_id" dataSource={vendors} pagination={false} scroll={{x:650}} columns={[{title:'BUSINESS',key:'name',render:(_,v)=><div className="table-person"><Avatar>{initials(v.businessName)}</Avatar><span><b>{v.businessName}</b><small>{v.mainCategory} · {v.city}</small></span></div>},{title:'STATUS',dataIndex:'verificationStatus',render:v=><Tag color={v==='approved'?'green':'gold'}>{v||'pending'}</Tag>},{title:'ACTION',key:'action',render:(_,v)=><Button onClick={()=>onNavigate('vendors')}>Open</Button>}]} locale={{emptyText:<Empty description="Create a vendor account to get started"/>}} /></Card></>;
}

function UploadField({ label, accept = 'image/jpeg,image/png,image/webp', onFile, multiple = false }) {
  const [fileList, setFileList] = useState([]);
  return <Form.Item label={label}><Upload accept={accept} listType="picture" maxCount={multiple ? 10 : 1} multiple={multiple} fileList={fileList} beforeUpload={file => { onFile(multiple ? fileList.map(x=>x.originFileObj).filter(Boolean).concat(file) : file); const item={uid:file.uid,name:file.name,status:'done',originFileObj:file}; setFileList(multiple ? old=>[...old,item] : [item]); return false; }} onRemove={file=>{setFileList(old=>old.filter(x=>x.uid!==file.uid));onFile(multiple?fileList.filter(x=>x.uid!==file.uid).map(x=>x.originFileObj):null);}}><Button icon={<UploadOutlined />}>Choose {multiple ? 'images' : 'image'}</Button></Upload></Form.Item>;
}

function AdminModals(props) {
  const { modal,setModal,listingVendor,userForm,vendorForm,listingForm,categoryForm,bannerForm,postTypeForm,editingPostType,vendorFiles,setVendorFiles,listingFiles,setListingFiles,setCategoryImage,setBannerImage,onCreateUser,onCreateVendor,onCreateListing,onCreateCategory,onCreateBanner,onSavePostType }=props;
  const close=()=>setModal('');
  const config={user:['Create user',userForm,onCreateUser],vendor:['Create vendor',vendorForm,onCreateVendor],listing:[`Add listing · ${listingVendor?.businessName||''}`,listingForm,onCreateListing],category:['Create category',categoryForm,onCreateCategory],banner:['Create home banner',bannerForm,onCreateBanner],jobPostType:[editingPostType?'Edit job post type':'Create job post type',postTypeForm,onSavePostType]};
  const current=config[modal];
  return <Modal open={!!current} title={current?.[0]} onCancel={close} onOk={()=>current?.[1].submit()} okText={modal==='listing'?'Create listing':'Save'} width={700} destroyOnClose>
    {modal==='user'&&<Form form={userForm} layout="vertical" onFinish={onCreateUser} initialValues={{countryCode:'+91',role:'user'}}><Row gutter={12}><Col xs={24} sm={8}><Form.Item label="Country code" name="countryCode"><Input /></Form.Item></Col><Col xs={24} sm={16}><Form.Item label="Phone number" name="phone" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Name" name="name"><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Email" name="email"><Input type="email" /></Form.Item></Col><Col span={24}><Form.Item label="Role" name="role"><Select options={[{value:'user',label:'Customer'},{value:'serviceProvider',label:'Service provider'},{value:'shopOwner',label:'Shop owner'}]} /></Form.Item></Col></Row><Alert showIcon type="info" message="Admin-created accounts do not complete OTP verification." /></Form>}
    {modal==='vendor'&&<Form form={vendorForm} layout="vertical" onFinish={onCreateVendor} initialValues={{countryCode:'+91',role:'serviceProvider',city:'Jaipur',state:'Rajasthan',district:'Jaipur',area:'Vaishali Nagar',pinCode:'302021',latitude:26.958695,longitude:75.690729}}><Alert className="modal-note" showIcon type="info" message="Creates a pending vendor account. Approve it from Vendors before its products appear to customers." /><Row gutter={12}><Col xs={24} sm={8}><Form.Item label="Country code" name="countryCode"><Input /></Form.Item></Col><Col xs={24} sm={16}><Form.Item label="Phone" name="phone" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Owner name" name="fullName" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Business name" name="businessName" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Role" name="role"><Select options={[{value:'serviceProvider',label:'Service provider'},{value:'shopOwner',label:'Shop owner'}]} /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Main category" name="mainCategory" rules={[{required:true}]}><Input placeholder="Electrician" /></Form.Item></Col><Col span={24}><Form.Item label="Description" name="businessDescription" rules={[{required:true}]}><Input.TextArea rows={2} /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Email" name="email"><Input type="email" /></Form.Item></Col>{['address','area','city','district','state','pinCode'].map(field=><Col xs={24} sm={12} key={field}><Form.Item label={field[0].toUpperCase()+field.slice(1)} name={field} rules={['address','area','city','state','pinCode'].includes(field)?[{required:true}]:[]}><Input /></Form.Item></Col>)}<Col xs={12}><Form.Item label="Latitude" name="latitude"><InputNumber className="full-width" /></Form.Item></Col><Col xs={12}><Form.Item label="Longitude" name="longitude"><InputNumber className="full-width" /></Form.Item></Col><Col xs={24} sm={8}><UploadField label="Profile photo" onFile={f=>setVendorFiles(old=>({...old,profilePhoto:f}))}/></Col><Col xs={24} sm={8}><UploadField label="Business logo" onFile={f=>setVendorFiles(old=>({...old,businessLogo:f}))}/></Col><Col xs={24} sm={8}><UploadField label="Cover image" onFile={f=>setVendorFiles(old=>({...old,businessCoverImage:f}))}/></Col></Row></Form>}
    {modal==='listing'&&<Form form={listingForm} layout="vertical" onFinish={onCreateListing} initialValues={{listingType:listingVendor?.role==='shopOwner'?'product':'service',category:listingVendor?.mainCategory}}><Row gutter={12}><Col xs={24} sm={12}><Form.Item label="Listing type" name="listingType" rules={[{required:true}]}><Select options={[{value:'product',label:'Product'},{value:'service',label:'Service'},{value:'food',label:'Food'}]} /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Name" name="name" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Category" name="category" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={6}><Form.Item label="Price" name="price"><InputNumber min={0} className="full-width" /></Form.Item></Col><Col xs={24} sm={6}><Form.Item label="Unit" name="unit"><Input placeholder="piece" /></Form.Item></Col><Col span={24}><Form.Item label="Description" name="description"><Input.TextArea rows={2}/></Form.Item></Col><Col span={24}><UploadField label="Product/service images (required)" multiple onFile={setListingFiles}/></Col></Row></Form>}
    {modal==='category'&&<Form form={categoryForm} layout="vertical" onFinish={onCreateCategory}><Row gutter={12}><Col xs={24} sm={12}><Form.Item label="Name" name="name" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Type" name="categoryType" rules={[{required:true}]}><Select options={[{value:'service',label:'Service'},{value:'shop',label:'Shop'}]} /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Group" name="groupName"><Input /></Form.Item></Col><Col xs={24} sm={12}><UploadField label="Category image (optional)" onFile={setCategoryImage}/></Col></Row></Form>}
    {modal==='jobPostType'&&<Form form={postTypeForm} layout="vertical" onFinish={onSavePostType}><Alert showIcon type="info" message="Only active post types appear in the vendor job form. Deactivating a type does not remove jobs already using it."/><Form.Item label="Post type name" name="name" rules={[{required:true,whitespace:true,max:80}]}><Input size="large" maxLength={80} placeholder="e.g. Full-time, Part-time, Contract"/></Form.Item><Form.Item label="Description (optional)" name="description" rules={[{max:300}]}><Input.TextArea rows={3} maxLength={300} showCount placeholder="A short explanation for vendors"/></Form.Item></Form>}
    {modal==='banner'&&<Form form={bannerForm} layout="vertical" onFinish={onCreateBanner} initialValues={{navigationType:'page',sortOrder:0}}><Row gutter={12}><Col span={24}><UploadField label="Banner image (required)" onFile={setBannerImage}/></Col><Col xs={24} sm={12}><Form.Item label="Title" name="title" rules={[{required:true}]}><Input /></Form.Item></Col><Col xs={24} sm={12}><Form.Item label="Navigation type" name="navigationType"><Select options={[{value:'page',label:'Internal page'},{value:'link',label:'External or local link'}]} /></Form.Item></Col><Col span={24}><Form.Item label="Navigation target" name="navigationTarget" rules={[{required:true}]}><Input placeholder="home or https://example.com" /></Form.Item></Col><Col span={24}><Form.Item label="Description" name="description"><Input.TextArea rows={2}/></Form.Item></Col><Col xs={24} sm={8}><Form.Item label="Display order" name="sortOrder"><InputNumber min={0} className="full-width" /></Form.Item></Col></Row></Form>}
  </Modal>;
}

function ContentEditor({type,setType,form,loading,onSave}) {
  const labels={'about-us':'About Us','privacy-policy':'Privacy Policy','terms-and-conditions':'Terms & Conditions'};
  return <Card className="admin-table-card"><div className="content-editor-toolbar"><div><Title level={4}>Page sections</Title><Text type="secondary">Add as many ordered sections as this page needs.</Text></div><Select value={type} onChange={setType} options={sections.map(v=>({value:v,label:labels[v]}))} /></div><Form form={form} layout="vertical" onFinish={onSave}><Form.List name="sections">{(fields,{add,remove,move})=><div className="content-section-list">{fields.map((field,index)=><Card key={field.key} size="small" title={`Section ${index+1}`} extra={<Space><Button size="small" disabled={index===0} onClick={()=>move(index,index-1)}>Up</Button><Button size="small" disabled={index===fields.length-1} onClick={()=>move(index,index+1)}>Down</Button><Button danger size="small" onClick={()=>remove(field.name)}>Remove</Button></Space>}><Form.Item name={[field.name,'heading']} label="Heading" rules={[{required:true}]}><Input size="large" /></Form.Item><Form.Item name={[field.name,'description']} label="Description" rules={[{required:true}]}><Input.TextArea rows={4} maxLength={10000} showCount /></Form.Item></Card>)}</div>}</Form.List><Space className="content-editor-actions"><Button icon={<PlusOutlined />} onClick={()=>form.setFieldsValue({sections:[...(form.getFieldValue('sections')||[]),{heading:'',description:''}]})}>Add section</Button><Button type="primary" htmlType="submit" loading={loading}>Save {labels[type]}</Button></Space></Form></Card>;
}
