
import React, { useState, useEffect } from 'react';
import { FuturesContract, WalletInfo } from '../types';
import { xrplApi } from '../services/xrplApi';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, Clock, AlertTriangle, Zap, ArrowUpRight, ArrowDownRight, Wallet, Loader2 } from 'lucide-react';
import { OrderBook } from './OrderBook';

interface FuturesInterfaceProps {
    wallet: WalletInfo | null;
    onRefreshWallet: () => void;
}

const generateChartData = (basePrice: number) => {
    let price = basePrice;
    return Array.from({ length: 50 }).map((_, i) => {
        price = price * (1 + (Math.random() - 0.5) * 0.05);
        return { name: i, price: price, spot: price * (1 - Math.random() * 0.02) };
    });
};

export const FuturesInterface: React.FC<FuturesInterfaceProps> = ({ wallet, onRefreshWallet }) => {
    const [contracts, setContracts] = useState<FuturesContract[]>([]);
    const [activeContract, setActiveContract] = useState<FuturesContract | null>(null);
    const [chartData, setChartData] = useState<any[]>([]);
    
    // Trading State
    const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
    const [leverage, setLeverage] = useState<number>(5);
    const [size, setSize] = useState<string>('100');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        const load = async () => {
            const data = await xrplApi.getFuturesContracts();
            setContracts(data);
            if(data.length > 0) {
                setActiveContract(data[0]);
                setChartData(generateChartData(data[0].markPrice));
            }
        };
        load();
        
        // Simulate live updates
        const interval = setInterval(load, 2000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if(activeContract) {
            // Update chart with latest mark price (simulate push)
            setChartData(prev => {
                const newData = [...prev.slice(1), { 
                    name: prev[prev.length-1].name + 1, 
                    price: activeContract.markPrice,
                    spot: activeContract.indexPrice
                }];
                return newData;
            });
        }
    }, [contracts]); // Triggers when contracts update from polling

    if (!activeContract) return <div className="p-10 text-center"><Loader2 className="animate-spin mx-auto text-blue-500" /></div>;

    // Calculations
    const numSize = parseFloat(size) || 0;
    const positionValue = numSize * activeContract.markPrice;
    const requiredMargin = positionValue / leverage;
    
    // Liq Price Calc
    const liqPrice = side === 'LONG' 
        ? activeContract.markPrice * (1 - (1/leverage) * 0.8)
        : activeContract.markPrice * (1 + (1/leverage) * 0.8);

    const handleTrade = async () => {
        if(!wallet) return alert("Connect Wallet");
        setIsSubmitting(true);
        try {
            await xrplApi.openFuturesPosition(activeContract.id, side, numSize, leverage);
            onRefreshWallet();
            // Reset
            setSize('100');
        } catch(e: any) {
            alert(e.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="animate-fade-in grid grid-cols-1 lg:grid-cols-4 gap-6 h-[calc(100vh-140px)]">
            
            {/* LEFT: Chart & Info */}
            <div className="lg:col-span-3 flex flex-col gap-6 overflow-y-auto pr-2 custom-scrollbar">
                
                {/* Header */}
                <div className="bg-xrpl-card border border-gray-800 rounded-xl p-4 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <select 
                            value={activeContract.id}
                            onChange={(e) => {
                                const c = contracts.find(x => x.id === e.target.value);
                                if(c) setActiveContract(c);
                            }}
                            className="bg-black border border-gray-700 rounded px-3 py-2 text-white font-bold"
                        >
                            {contracts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <div className="text-2xl font-mono font-bold text-white">${activeContract.markPrice.toFixed(2)}</div>
                        <div className="text-sm text-gray-500 flex gap-4">
                            <span>Index: <span className="text-gray-300">${activeContract.indexPrice.toFixed(2)}</span></span>
                            <span>Funding: <span className="text-orange-400">{(activeContract.fundingRate * 100).toFixed(4)}%</span></span>
                            <span>24h Vol: <span className="text-gray-300">{(activeContract.openInterest * 0.1).toLocaleString()} t</span></span>
                        </div>
                    </div>
                </div>

                {/* Chart */}
                <div className="bg-xrpl-card border border-gray-800 rounded-xl p-4 flex-1 min-h-[350px] relative">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                            <defs>
                                <linearGradient id="colorMark" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <XAxis dataKey="name" hide />
                            <YAxis domain={['auto', 'auto']} orientation="right" tick={{fill:'#6b7280'}} />
                            <Tooltip contentStyle={{backgroundColor: '#111827', borderColor: '#374151', color: '#fff'}} />
                            <Area type="monotone" dataKey="price" stroke="#3b82f6" fill="url(#colorMark)" strokeWidth={2} name="Futures Price" />
                            <Area type="monotone" dataKey="spot" stroke="#10b981" fill="none" strokeWidth={1} strokeDasharray="3 3" name="Spot Index" />
                        </AreaChart>
                    </ResponsiveContainer>
                    <div className="absolute top-4 left-4 flex gap-4 text-xs">
                         <div className="flex items-center gap-1"><div className="w-3 h-0.5 bg-blue-500"></div> Mark Price</div>
                         <div className="flex items-center gap-1"><div className="w-3 h-0.5 bg-green-500 border-dashed border-b"></div> Spot Index</div>
                    </div>
                </div>

                {/* Depth / Orderbook Preview */}
                <div className="h-64 flex gap-6">
                    <div className="flex-1">
                        <OrderBook 
                            bids={Array.from({length:8}).map((_,i) => ({id:`b-${i}`, price: activeContract.markPrice*(1-(i+1)*0.001), amount: 100+i*50, type:'buy', total:0}))} 
                            asks={Array.from({length:8}).map((_,i) => ({id:`a-${i}`, price: activeContract.markPrice*(1+(i+1)*0.001), amount: 100+i*50, type:'sell', total:0}))} 
                            ticker={activeContract.name} 
                        />
                    </div>
                    {/* Contract Specs */}
                    <div className="flex-1 bg-xrpl-card border border-gray-800 rounded-lg p-4">
                        <h3 className="text-xs font-bold text-gray-400 uppercase mb-4">Contract Specifications</h3>
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between border-b border-gray-800 pb-2">
                                <span className="text-gray-500">Underlying Asset</span>
                                <span className="text-white">{activeContract.underlyingTicker} (Spot)</span>
                            </div>
                            <div className="flex justify-between border-b border-gray-800 pb-2">
                                <span className="text-gray-500">Expiration</span>
                                <span className="text-white">{activeContract.expiryDate.toLocaleDateString()}</span>
                            </div>
                             <div className="flex justify-between border-b border-gray-800 pb-2">
                                <span className="text-gray-500">Contract Size</span>
                                <span className="text-white">1 Tonne / Contract</span>
                            </div>
                             <div className="flex justify-between border-b border-gray-800 pb-2">
                                <span className="text-gray-500">Max Leverage</span>
                                <span className="text-white">20x</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* RIGHT: Trading Form */}
            <div className="bg-xrpl-card border border-gray-800 rounded-xl p-6 h-fit sticky top-0 flex flex-col gap-6">
                
                {/* Tabs */}
                <div className="grid grid-cols-2 bg-gray-900 rounded p-1">
                    <button 
                        onClick={() => setSide('LONG')}
                        className={`py-2 text-sm font-bold rounded transition-colors ${side === 'LONG' ? 'bg-green-600 text-white' : 'text-gray-500 hover:text-white'}`}
                    >
                        Long
                    </button>
                    <button 
                        onClick={() => setSide('SHORT')}
                        className={`py-2 text-sm font-bold rounded transition-colors ${side === 'SHORT' ? 'bg-red-600 text-white' : 'text-gray-500 hover:text-white'}`}
                    >
                        Short
                    </button>
                </div>

                {/* Inputs */}
                <div className="space-y-4">
                     <div>
                        <label className="text-xs text-gray-500 block mb-1">Leverage ({leverage}x)</label>
                        <input 
                            type="range" 
                            min="1" max="20" 
                            value={leverage} 
                            onChange={e => setLeverage(parseInt(e.target.value))}
                            className="w-full accent-blue-500"
                        />
                        <div className="flex justify-between text-[10px] text-gray-600 mt-1">
                            <span>1x</span><span>5x</span><span>10x</span><span>20x</span>
                        </div>
                     </div>

                     <div>
                         <label className="text-xs text-gray-500 block mb-1">Size (Contracts)</label>
                         <div className="relative">
                            <input 
                                type="number" 
                                value={size} 
                                onChange={e => setSize(e.target.value)}
                                className="w-full bg-black border border-gray-700 rounded p-3 pr-24 text-white font-mono focus:border-blue-500 focus:outline-none"
                            />
                            <span className="absolute right-10 top-1/2 -translate-y-1/2 text-gray-500 text-xs pointer-events-none">tCO₂e</span>
                         </div>
                     </div>
                </div>

                {/* Summary */}
                <div className="bg-gray-900/50 rounded p-4 space-y-3 border border-gray-800">
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Value</span>
                        <span className="text-white font-mono">{positionValue.toLocaleString()} XRP</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Cost (Margin)</span>
                        <span className="text-white font-bold font-mono">{requiredMargin.toLocaleString()} XRP</span>
                    </div>
                    <div className="h-px bg-gray-700 my-1"></div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Est. Liq Price</span>
                        <span className="text-orange-400 font-mono">{liqPrice.toFixed(2)}</span>
                    </div>
                </div>

                {/* Action */}
                {!wallet ? (
                    <button disabled className="w-full bg-gray-800 text-gray-500 font-bold py-3 rounded cursor-not-allowed">
                        Connect Wallet to Trade
                    </button>
                ) : (
                    <button 
                        onClick={handleTrade}
                        disabled={isSubmitting}
                        className={`w-full font-bold py-4 rounded text-white transition-all shadow-lg flex items-center justify-center gap-2 ${
                            side === 'LONG' 
                                ? 'bg-green-600 hover:bg-green-500 shadow-green-900/20' 
                                : 'bg-red-600 hover:bg-red-500 shadow-red-900/20'
                        }`}
                    >
                        {isSubmitting ? <Loader2 className="animate-spin" /> : `${side} ${activeContract.name}`}
                    </button>
                )}

                <div className="flex items-start gap-2 text-xs text-gray-500 bg-blue-900/10 p-3 rounded border border-blue-900/20">
                    <Zap size={14} className="mt-0.5 text-blue-400" />
                    <p>Trades are settled on the XRPL via a mock derivatives layer. Margin is locked in XRP.</p>
                </div>
            </div>

        </div>
    );
};
