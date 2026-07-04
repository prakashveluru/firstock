import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sha256 } from '../utils/crypto';
import { KeyRound, User, Lock, Hash, Activity } from 'lucide-react';

const Login = () => {
  const [formData, setFormData] = useState({
    userId: '',
    password: '',
    TOTP: '',
    vendorCode: '',
    apiKey: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const hashedPassword = await sha256(formData.password);
      
      const response = await fetch('https://api.firstock.in/V1/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: formData.userId,
          password: hashedPassword,
          TOTP: formData.TOTP,
          vendorCode: formData.vendorCode,
          apiKey: formData.apiKey
        })
      });

      const data = await response.json();
      console.log("Login API Response:", data);
      
      if (data.status?.toLowerCase() === 'success') {
        const token = data.data.jKey || data.data.susertoken;
        localStorage.setItem('firstock_token', token);
        localStorage.setItem('firstock_userId', formData.userId);
        navigate('/dashboard');
      } else {
        setError(data.message || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      console.error(err);
      setError('An error occurred while connecting to the API.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface p-8 rounded-2xl shadow-xl border border-slate-700">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-4">
            <Activity className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-slate-100">Welcome Back</h1>
          <p className="text-slate-400 mt-2">Login to your trading dashboard</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-danger/10 border border-danger/50 rounded-lg text-danger text-sm text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              name="userId"
              required
              placeholder="User ID"
              className="w-full pl-11 pr-4 py-3 bg-background border border-slate-700 rounded-lg focus:outline-none focus:border-primary text-slate-100 transition-colors"
              value={formData.userId}
              onChange={handleChange}
            />
          </div>
          
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="password"
              name="password"
              required
              placeholder="Password"
              className="w-full pl-11 pr-4 py-3 bg-background border border-slate-700 rounded-lg focus:outline-none focus:border-primary text-slate-100 transition-colors"
              value={formData.password}
              onChange={handleChange}
            />
          </div>

          <div className="relative">
            <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              name="TOTP"
              required
              placeholder="TOTP"
              className="w-full pl-11 pr-4 py-3 bg-background border border-slate-700 rounded-lg focus:outline-none focus:border-primary text-slate-100 transition-colors"
              value={formData.TOTP}
              onChange={handleChange}
            />
          </div>

          <div className="relative">
            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              name="vendorCode"
              required
              placeholder="Vendor Code"
              className="w-full pl-11 pr-4 py-3 bg-background border border-slate-700 rounded-lg focus:outline-none focus:border-primary text-slate-100 transition-colors"
              value={formData.vendorCode}
              onChange={handleChange}
            />
          </div>

          <div className="relative">
            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="password"
              name="apiKey"
              required
              placeholder="API Key"
              className="w-full pl-11 pr-4 py-3 bg-background border border-slate-700 rounded-lg focus:outline-none focus:border-primary text-slate-100 transition-colors"
              value={formData.apiKey}
              onChange={handleChange}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-primary hover:bg-blue-600 text-white font-medium rounded-lg transition-colors flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Authenticating...' : 'Secure Login'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
