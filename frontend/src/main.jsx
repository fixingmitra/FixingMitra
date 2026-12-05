import React from 'react';
import ReactDOM from 'react-dom/client';
import 'antd/dist/reset.css';
import './style.css';
import './admin-overrides.css';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
);
