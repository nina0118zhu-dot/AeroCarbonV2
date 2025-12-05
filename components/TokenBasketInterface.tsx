

import React, { useState, useEffect } from 'react';
import { xrplApi } from '../services/xrplApi';
import { mockBackend, RedemptionRecord } from '../services/mockBackend';
import { WalletInfo, BasketState, CarbonProject } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { pdfService } from '../services/pdfService';
import { Layers, ArrowDown, ArrowUp, Info, CheckCircle, AlertCircle, Loader2, Wallet, RefreshCw, BarChart2, QrCode } from 'lucide-react';

interface TokenBasketInterfaceProps {
    wallet: WalletInfo | null;
    onRefreshWallet: () => void;
}

export const TokenBasketInterface: React.FC<TokenBasketInterfaceProps> = ({ wallet, onRefreshWallet }) => {
    const [activeTab, setActiveTab] = useState<'MINT' | 'REDEEM'>('MINT');
    const [basketState, setBasketState] = useState<BasketState | null>(null);
    const [projects, setProjects] = useState<CarbonProject[]>([]);
    
    // Mint Form State
    const [eligibleAssets, setEligibleAssets] = useState<{ticker: string, balance: number, project: CarbonProject}[]>([]);
    const [selectedAssets, setSelectedAssets] = useState<Record<string, number>>({}); // Ticker -> Amount
    
    // Redeem Form State
    const [redeemAmount, setRedeemAmount] = useState<string>('');
    const [lastRedemption, setLastRedemption] = useState<RedemptionRecord | null>(null);
    
    // Process State
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    // Re-check wallet eligibility when wallet updates
    useEffect(() => {
        if (wallet && projects.length > 0) {
            checkWalletEligibility();
        }
    }, [wallet, projects]);

    const loadData = async () => {
        const [bkState, projs] = await Promise.all([
            xrplApi.getBasketState(),
            xrplApi.getProjects()
        ]);
        setBasketState(bkState);
        setProjects(projs);
    };

    const checkWalletEligibility = () => {
        if (!wallet) return;
        const eligible = wallet.assets
            .map(asset => {
                const proj = projects.find(p => p.tokenTicker === asset.ticker);
                if (!proj) return null;
                // Check Rules: Verra/GS + 2018
                const isEligible = mockBackend.checkBasketEligibility(proj);
                if (isEligible) return { ticker: asset.ticker, balance: asset.amount, project: proj };
                return null;
            })
            .filter((item): item is {ticker: string, balance: number, project: CarbonProject} => item !== null);
        
        setEligibleAssets(eligible);
    };

    const handleSelectAsset = (ticker: string, checked: boolean) => {
        const newSelected = { ...selectedAssets };
        if (checked) {
            newSelected[ticker] = 0; // Init with 0
        } else {
            delete newSelected[ticker];
        }
        setSelectedAssets(newSelected);
    };

    const handleAmountChange = (ticker: string, val: string) => {
        const newSelected = { ...selectedAssets };
        newSelected[ticker] = parseFloat(val) || 0;
        setSelectedAssets(newSelected);
    };

    // Calc Totals
    const totalInput = Object.values(selectedAssets).reduce((a, b) => a + b, 0);
    const estimatedFee = totalInput * (basketState?.feeRate || 0.001);
    const estimatedOutput = totalInput - estimatedFee;

    const handleMint = async () => {
        setIsSubmitting(true);
        try {
            const inputs = Object.entries(selectedAssets).map(([t, a]) => ({ ticker: t, amount: a }));
            // Validation
            for (const inp of inputs) {
                const asset = eligibleAssets.find(a => a.ticker === inp.ticker);
                if (!asset || inp.amount > asset.balance) throw new Error(`Insufficient balance for ${inp.ticker}`);
                if (inp.amount <= 0) throw new Error(`Invalid amount for ${inp.ticker}`);
            }

            await xrplApi.mintBasketToken(inputs);
            setSuccessMsg(`Successfully minted ${estimatedOutput.toFixed(2)} BCT-XRPL!`);
            onRefreshWallet();
            setSelectedAssets({});
            loadData(); // Refresh reserves
        } catch (e: any) {
            alert(e.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRedeem = async () => {
        if (!wallet) return;
        setIsSubmitting(true);
        try {
            const amt = parseFloat(redeemAmount);
            const bctBalance = wallet.assets.find(a => a.ticker === 'BCT-XRPL')?.amount || 0;
            
            if (amt > bctBalance) throw new Error("Insufficient BCT-XRPL Balance");
            if (amt <= 0) throw new Error("Invalid Amount");

            const record = await xrplApi.redeemBasketToken(amt);
            setLastRedemption(record);
            
            // Generate friendly message
            const assetsStr = record.underlyingReceived.map(a => `${a.amount.toFixed(1)} ${a.ticker}`).join(', ');
            setSuccessMsg(`Redemption Complete. Received: ${assetsStr}`);

            onRefreshWallet();
            setRedeemAmount('');
            loadData();
        } catch (e: any) {
            alert(e.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDownloadCert = () => {
        if (!lastRedemption) return;
        pdfService.generateRedemptionCertificate(lastRedemption);
    };

    // Chart Data
    const chartData = basketState?.reserves.map(r => ({
        name: r.ticker,
        value: r.amount
    })) || [];
    const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#A284F6'];

    if (!basketState) return <div className="flex justify-center p-10"><Loader2 className="animate-spin text-white" /></div>;

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-900/40 to-purple-900/40 border border-blue-800/50 rounded-2xl p-6 relative overflow-hidden shadow-2xl">
                 <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                             <div className="bg-blue-500 p-2 rounded-lg">
                                 <Layers className="text-white w-6 h-6" />
                             </div>
                             <div>
                                <h2 className="text-2xl font-bold text-white">BCT-XRPL Token Basket</h2>
                                <p className="text-xs text-blue-300 font-mono">Managed by AeroCarbon Protocol</p>
                             </div>
                        </div>
                        <p className="text-gray-300 max-w-2xl text-sm leading-relaxed mb-4">
                            A standardized basket token backed 1:1 by Verra & Gold Standard carbon credits (Vintage ≥ 2018).
                            Mint BCT to consolidate liquidity or Redeem to take delivery of specific underlying assets.
                        </p>
                        
                        <div className="flex gap-6 text-xs font-mono">
                             <div>
                                 <span className="text-gray-500 block">Total Reserve</span>
                                 <span className="text-white font-bold text-lg">{basketState.totalSupply.toLocaleString()} t</span>
                             </div>
                             <div>
                                 <span className="text-gray-500 block">Collateral Ratio</span>
                                 <span className="text-green-400 font-bold text-lg">100%</span>
                             </div>
                             <div>
                                 <span className="text-gray-500 block">Swap Fee</span>
                                 <span className="text-white font-bold text-lg">{(basketState.feeRate * 100).toFixed(1)}%</span>
                             </div>
                        </div>
                    </div>

                    <div className="bg-black/30 p-4 rounded-xl border border-white/10 w-full md:w-64">
                         <h4 className="text-xs text-gray-400 font-bold uppercase mb-3">Live Basket Composition</h4>
                         <div className="h-32">
                             <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={chartData}
                                        innerRadius={25}
                                        outerRadius={40}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {chartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <RechartsTooltip 
                                        contentStyle={{ backgroundColor: '#1a1d21', borderColor: '#334155', borderRadius: '8px', fontSize: '10px' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                </PieChart>
                             </ResponsiveContainer>
                         </div>
                    </div>
                </div>
            </div>

            {/* Main Interface */}
            <div className="bg-xrpl-card border border-gray-800 rounded-2xl overflow-hidden shadow-lg">
                <div className="flex border-b border-gray-800">
                    <button 
                        onClick={() => { setActiveTab('MINT'); setSuccessMsg(null); setLastRedemption(null); }}
                        className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'MINT' ? 'bg-blue-600/10 text-blue-400 border-b-2 border-blue-400' : 'text-gray-500 hover:text-white'}`}
                    >
                        <ArrowDown size={16} /> Mint BCT (Deposit)
                    </button>
                    <button 
                         onClick={() => { setActiveTab('REDEEM'); setSuccessMsg(null); setLastRedemption(null); }}
                         className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'REDEEM' ? 'bg-orange-600/10 text-orange-400 border-b-2 border-orange-400' : 'text-gray-500 hover:text-white'}`}
                    >
                        <ArrowUp size={16} /> Redeem Underlying (Withdraw)
                    </button>
                </div>

                <div className="p-8">
                    {/* SUCCESS MESSAGE & CERTIFICATE DOWNLOAD */}
                    {successMsg && (
                        <div className="bg-green-900/10 border border-green-800 rounded-xl p-6 mb-8 text-center animate-fade-in">
                            <div className="w-12 h-12 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-3 text-green-500">
                                <CheckCircle size={24} />
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Transaction Successful</h3>
                            <p className="text-sm text-gray-400 mb-6">{successMsg}</p>
                            
                            {lastRedemption && (
                                <button 
                                    onClick={handleDownloadCert}
                                    className="bg-white hover:bg-gray-100 text-green-900 font-bold py-3 px-6 rounded-lg flex items-center justify-center gap-2 mx-auto shadow-lg transition-transform hover:scale-105"
                                >
                                    <QrCode size={18} /> Download Redemption Certificate
                                </button>
                            )}
                        </div>
                    )}

                    {!wallet && (
                        <div className="text-center py-12">
                            <Wallet className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                            <p className="text-gray-400">Connect your wallet to interact with the Basket.</p>
                        </div>
                    )}

                    {/* MINT TAB */}
                    {wallet && activeTab === 'MINT' && !lastRedemption && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="space-y-4">
                                <h3 className="font-bold text-white flex items-center gap-2">
                                    <CheckCircle size={16} className="text-green-500" /> Eligible Assets in Wallet
                                </h3>
                                <p className="text-xs text-gray-400">
                                    Only Verra/Gold Standard credits with Vintage ≥ 2018 can be deposited.
                                </p>
                                
                                <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
                                    {eligibleAssets.length === 0 ? (
                                        <div className="p-6 bg-gray-900/50 rounded-lg text-center text-gray-500 text-sm">
                                            No eligible assets found in your wallet.
                                        </div>
                                    ) : (
                                        eligibleAssets.map(item => (
                                            <div key={item.ticker} className={`p-4 rounded-lg border flex items-center gap-4 transition-all ${selectedAssets[item.ticker] !== undefined ? 'bg-blue-900/20 border-blue-500' : 'bg-gray-900/30 border-gray-800 hover:border-gray-700'}`}>
                                                <input 
                                                    type="checkbox"
                                                    checked={selectedAssets[item.ticker] !== undefined}
                                                    onChange={(e) => handleSelectAsset(item.ticker, e.target.checked)}
                                                    className="w-5 h-5 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-offset-0 focus:ring-0"
                                                />
                                                <div className="flex-1">
                                                    <div className="flex justify-between">
                                                        <span className="font-bold text-white">{item.ticker}</span>
                                                        <span className="text-xs text-gray-400 font-mono">Bal: {item.balance}</span>
                                                    </div>
                                                    <div className="text-xs text-gray-500">
                                                        {item.project.vintage} • {item.project.standard}
                                                    </div>
                                                </div>
                                                {selectedAssets[item.ticker] !== undefined && (
                                                    <div className="w-24">
                                                        <input 
                                                            type="number" 
                                                            value={selectedAssets[item.ticker] || ''}
                                                            onChange={(e) => handleAmountChange(item.ticker, e.target.value)}
                                                            className="w-full bg-black border border-blue-500/50 rounded p-1 text-right text-sm text-white focus:outline-none"
                                                            placeholder="0.00"
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="bg-gray-900/50 p-6 rounded-xl border border-gray-800 h-fit">
                                <h3 className="font-bold text-white mb-4">Deposit Summary</h3>
                                
                                <div className="space-y-3 text-sm mb-6">
                                    <div className="flex justify-between">
                                        <span className="text-gray-500">Total Input</span>
                                        <span className="text-white font-mono">{totalInput.toFixed(2)} t</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-gray-500">Platform Fee (0.1%)</span>
                                        <span className="text-red-400 font-mono">-{estimatedFee.toFixed(2)} t</span>
                                    </div>
                                    <div className="h-px bg-gray-700 my-2"></div>
                                    <div className="flex justify-between text-lg font-bold">
                                        <span className="text-blue-400">You Receive</span>
                                        <span className="text-white font-mono">{estimatedOutput.toFixed(2)} BCT</span>
                                    </div>
                                </div>

                                <button 
                                    onClick={handleMint}
                                    disabled={totalInput <= 0 || isSubmitting}
                                    className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-colors"
                                >
                                    {isSubmitting ? <Loader2 className="animate-spin" /> : 'Confirm Mint'}
                                </button>
                                
                                <div className="mt-4 flex items-start gap-2 text-xs text-gray-500">
                                    <Info size={14} className="mt-0.5" />
                                    <p>Your underlying assets will be locked in the Basket Reserve contract. You receive fungible BCT-XRPL tokens in return.</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* REDEEM TAB */}
                    {wallet && activeTab === 'REDEEM' && !lastRedemption && (
                         <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                             <div>
                                 <h3 className="font-bold text-white mb-4">Redeem Configuration</h3>
                                 <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-800 mb-6">
                                     <div className="flex justify-between text-sm mb-2">
                                         <span className="text-gray-500">Your BCT Balance</span>
                                         <span className="text-white font-mono">
                                             {wallet.assets.find(a => a.ticker === 'BCT-XRPL')?.amount.toLocaleString() || 0} BCT
                                         </span>
                                     </div>
                                     <div className="relative">
                                         <input 
                                             type="number" 
                                             value={redeemAmount}
                                             onChange={(e) => setRedeemAmount(e.target.value)}
                                             className="w-full bg-black border border-gray-700 rounded-lg p-3 text-white font-mono focus:border-orange-500 outline-none"
                                             placeholder="Amount to Burn..."
                                         />
                                         <span className="absolute right-4 top-3 text-gray-500 text-sm">BCT</span>
                                     </div>
                                 </div>

                                 <div className="space-y-4">
                                     <h4 className="text-xs font-bold text-gray-500 uppercase">Redemption Logic</h4>
                                     <div className="p-3 bg-blue-900/10 border border-blue-900/30 rounded flex gap-3">
                                         <RefreshCw size={18} className="text-blue-400 shrink-0 mt-1" />
                                         <div>
                                             <h5 className="text-sm font-bold text-white">Auto-Allocation</h5>
                                             <p className="text-xs text-gray-400">
                                                 The protocol will automatically distribute underlying assets proportional to the deepest liquidity in the reserve.
                                             </p>
                                         </div>
                                     </div>
                                 </div>
                             </div>

                             <div className="bg-gray-900/50 p-6 rounded-xl border border-gray-800 h-fit">
                                 <h3 className="font-bold text-white mb-4">Redemption Summary</h3>
                                 {redeemAmount ? (
                                      <div className="space-y-3 text-sm mb-6">
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Burn Amount</span>
                                            <span className="text-orange-400 font-mono">-{parseFloat(redeemAmount).toFixed(2)} BCT</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Fee (0.1%)</span>
                                            <span className="text-gray-400 font-mono">{(parseFloat(redeemAmount) * 0.001).toFixed(2)} t</span>
                                        </div>
                                        <div className="h-px bg-gray-700 my-2"></div>
                                        <div className="flex justify-between text-lg font-bold">
                                            <span className="text-green-400">Est. Receive</span>
                                            <span className="text-white font-mono">{(parseFloat(redeemAmount) * 0.999).toFixed(2)} t</span>
                                        </div>
                                        <p className="text-xs text-gray-500 text-right mt-1">Mixed Underlying Assets</p>
                                    </div>
                                 ) : (
                                     <div className="text-center py-8 text-gray-500 text-sm">
                                         Enter an amount to see calculation.
                                     </div>
                                 )}

                                <button 
                                    onClick={handleRedeem}
                                    disabled={!redeemAmount || parseFloat(redeemAmount) <= 0 || isSubmitting}
                                    className="w-full bg-orange-600 hover:bg-orange-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-colors"
                                >
                                    {isSubmitting ? <Loader2 className="animate-spin" /> : 'Confirm Redemption'}
                                </button>
                             </div>
                         </div>
                    )}

                </div>
            </div>
        </div>
    );
};