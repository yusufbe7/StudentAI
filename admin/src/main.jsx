import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Finance from './pages/Finance.jsx';
import UsersPage from './pages/Users.jsx';
import Premium from './pages/Premium.jsx';
import Universities from './pages/Universities.jsx';
import Broadcast from './pages/Broadcast.jsx';
import Library from './pages/Library.jsx';
import Reports from './pages/Reports.jsx';
import Channels from './pages/Channels.jsx';
import Activity from './pages/Activity.jsx';
import SettingsPage from './pages/Settings.jsx';
import Login from './pages/Login.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="finance" element={<Finance />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="premium" element={<Premium />} />
          <Route path="universities" element={<Universities />} />
          <Route path="broadcast" element={<Broadcast />} />
          <Route path="library" element={<Library />} />
          <Route path="reports" element={<Reports />} />
          <Route path="channels" element={<Channels />} />
          <Route path="activity" element={<Activity />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  </React.StrictMode>,
);
