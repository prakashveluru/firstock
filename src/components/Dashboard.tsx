import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, User, TrendingUp, Briefcase, Activity } from 'lucide-react';
import OptionChain from './OptionChain';

interface UserDetails {
  clientId: string;
  clientName: string;
  email: string;
  phone: string;
}

interface Position {
  tradingSymbol: string;
  netQty: string;
  avgPrice: string;
  LTP: string;
  pnl: string;
  productType: string;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'optionChain'>('home');

  useEffect(() => {
    const token = localStorage.getItem('firstock_token');
    const userId = localStorage.getItem('firstock_userId');

    if (!token || !userId) {
      navigate('/login');
      return;
    }

    const fetchData = async () => {
      try {
        const payload = { jKey: token, userId };

        const [userRes, posRes] = await Promise.all([
          fetch('https://api.firstock.in/V1/userDetails', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }),
          fetch('https://api.firstock.in/V1/positionBook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })
        ]);

        const userData = await userRes.json();
        const posData = await posRes.json();

        if (userData.status?.toLowerCase() === 'success') {
          setUserDetails(userData.data);
        } else {
          throw new Error(userData.message || 'Failed to fetch user details');
        }

        if (posData.status?.toLowerCase() === 'success') {
          setPositions(posData.data || []);
        } else {
          setPositions([]);
        }
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Error fetching data. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('firstock_token');
    localStorage.removeItem('firstock_userId');
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header with Navigation */}
        <header className="bg-surface p-6 rounded-2xl border border-slate-700 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/20 rounded-full flex items-center justify-center text-primary">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-slate-100">Firstock Terminal</h1>
          </div>
          
          <div className="flex bg-background p-1 rounded-lg border border-slate-700 w-full md:w-auto">
            <button 
              onClick={() => setActiveTab('home')}
              className={`flex-1 md:flex-none px-6 py-2 rounded-md font-medium transition-colors ${activeTab === 'home' ? 'bg-surface text-primary shadow' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Positions
            </button>
            <button 
              onClick={() => setActiveTab('optionChain')}
              className={`flex-1 md:flex-none px-6 py-2 rounded-md font-medium transition-colors ${activeTab === 'optionChain' ? 'bg-surface text-primary shadow' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Option Chain
            </button>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors px-4 py-2 rounded-lg hover:bg-slate-700/50"
          >
            <LogOut className="w-5 h-5" />
            <span className="hidden md:inline">Logout</span>
          </button>
        </header>

        {error && (
          <div className="p-4 bg-danger/10 border border-danger/50 rounded-lg text-danger">
            {error}
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Profile Card */}
            <div className="col-span-1 bg-surface p-6 rounded-2xl border border-slate-700 shadow-sm space-y-6 h-fit">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-slate-700 rounded-full flex items-center justify-center">
                  <User className="w-7 h-7 text-slate-300" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-slate-100">{userDetails?.clientName || 'Trader'}</h2>
                  <p className="text-slate-400 text-sm">{userDetails?.clientId || 'ID: Unknown'}</p>
                </div>
              </div>
              <div className="space-y-3 pt-4 border-t border-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-400 text-sm">Email</span>
                  <span className="text-slate-200 text-sm">{userDetails?.email || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-sm">Phone</span>
                  <span className="text-slate-200 text-sm">{userDetails?.phone || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Positions Table */}
            <div className="col-span-1 lg:col-span-2 bg-surface p-6 rounded-2xl border border-slate-700 shadow-sm">
              <div className="flex items-center gap-3 mb-6">
                <Briefcase className="w-6 h-6 text-primary" />
                <h2 className="text-xl font-semibold text-slate-100">Open Positions</h2>
              </div>
              
              {positions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="border-b border-slate-700 text-slate-400 text-sm">
                        <th className="pb-3 font-medium">Symbol</th>
                        <th className="pb-3 font-medium">Product</th>
                        <th className="pb-3 font-medium text-right">Net Qty</th>
                        <th className="pb-3 font-medium text-right">Avg Price</th>
                        <th className="pb-3 font-medium text-right">LTP</th>
                        <th className="pb-3 font-medium text-right">P&L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/50">
                      {positions.map((pos, idx) => {
                        const pnlValue = parseFloat(pos.pnl || '0');
                        const isProfit = pnlValue >= 0;
                        
                        return (
                          <tr key={idx} className="hover:bg-slate-700/20 transition-colors">
                            <td className="py-4 font-medium text-slate-200">{pos.tradingSymbol}</td>
                            <td className="py-4 text-slate-400 text-sm">{pos.productType}</td>
                            <td className="py-4 text-right text-slate-300">{pos.netQty}</td>
                            <td className="py-4 text-right text-slate-300">₹{parseFloat(pos.avgPrice).toFixed(2)}</td>
                            <td className="py-4 text-right text-slate-300">₹{parseFloat(pos.LTP).toFixed(2)}</td>
                            <td className={`py-4 text-right font-medium ${isProfit ? 'text-success' : 'text-danger'}`}>
                              {isProfit ? '+' : ''}{pnlValue.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                  <Briefcase className="w-12 h-12 mb-3 opacity-20" />
                  <p>No open positions found.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'optionChain' && (
          <OptionChain />
        )}

      </div>
    </div>
  );
};

export default Dashboard;
