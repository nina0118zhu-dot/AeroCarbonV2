import React, { useState } from 'react';
import { xrplApi } from '../services/xrplApi';
import { mockBackend } from '../services/mockBackend';
import { Building2, UploadCloud, CheckCircle, ShieldCheck, Loader2, ArrowRight } from 'lucide-react';

export const CustodianDashboard: React.FC = () => {
    const [view, setView] = useState<'REGISTER' | 'UPLOAD'>('REGISTER');
    
    // Registration State
    const [regForm, setRegForm] = useState({ name: '', id: '', address: '' });
    const [isRegistering, setIsRegistering] = useState(false);
    const [custodianId, setCustodianId] = useState<string | null>(null);

    // Upload State
    const [proofForm, setProofForm] = useState({ ticker: '', amount: '', cid: 'QmHash...' }); // Mock CID
    const [isUploading, setIsUploading] = useState(false);
    const [uploadSuccess, setUploadSuccess] = useState(false);

    const handleRegister = async () => {
        setIsRegistering(true);
        try {
            // Generate a random mock address if empty for demo
            const addr = regForm.address || 'r' + Math.random().toString(36).substring(7).toUpperCase();
            const res = await xrplApi.registerCustodian(regForm.name, regForm.id, addr);
            setCustodianId(res.id);
            setView('UPLOAD');
        } catch(e) {
            alert(e);
        } finally {
            setIsRegistering(false);
        }
    };

    const handleUploadProof = async () => {
        if (!custodianId) return;
        setIsUploading(true);
        try {
            await xrplApi.uploadReserveProof(
                custodianId,
                proofForm.ticker,
                parseFloat(proofForm.amount),
                proofForm.cid
            );
            setUploadSuccess(true);
            setTimeout(() => setUploadSuccess(false), 3000);
        } catch(e) {
            alert(e);
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto animate-fade-in space-y-8">
            <div className="flex items-center gap-4 mb-6">
                <div className="bg-blue-900/20 p-3 rounded-full border border-blue-500/30">
                    <Building2 className="text-blue-400 w-8 h-8" />
                </div>
                <div>
                    <h2 className="text-2xl font-bold text-white">Custodian Dashboard</h2>
                    <p className="text-sm text-gray-400">Manage real-world reserve proofs and update the On-Chain Oracle.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Steps Sidebar */}
                <div className="col-span-1 space-y-4">
                    <button 
                        onClick={() => setView('REGISTER')}
                        className={`w-full text-left p-4 rounded-lg border transition-all ${view === 'REGISTER' ? 'bg-xrpl-accent/10 border-xrpl-accent text-white' : 'bg-gray-900 border-gray-800 text-gray-500'}`}
                    >
                        <h3 className="font-bold mb-1">1. Register Identity</h3>
                        <p className="text-xs opacity-70">KYC & On-Chain Account Setup</p>
                    </button>
                    <button 
                         onClick={() => custodianId && setView('UPLOAD')}
                         disabled={!custodianId}
                         className={`w-full text-left p-4 rounded-lg border transition-all ${view === 'UPLOAD' ? 'bg-xrpl-accent/10 border-xrpl-accent text-white' : 'bg-gray-900 border-gray-800 text-gray-500'}`}
                    >
                        <h3 className="font-bold mb-1">2. Reserve Oracle</h3>
                        <p className="text-xs opacity-70">Upload Proof of Reserve (PoR)</p>
                    </button>
                </div>

                {/* Main Form Area */}
                <div className="col-span-2 bg-xrpl-card border border-gray-800 rounded-xl p-8">
                    {view === 'REGISTER' && (
                        <div className="space-y-6 animate-fade-in">
                            <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                <ShieldCheck className="text-xrpl-accent" /> Custodian Registration
                            </h3>
                            
                            {custodianId ? (
                                <div className="bg-green-900/20 border border-green-800 p-6 rounded-lg text-center">
                                    <CheckCircle className="text-green-500 w-12 h-12 mx-auto mb-4" />
                                    <h4 className="text-white font-bold text-lg">Registration Verified</h4>
                                    <p className="text-sm text-gray-400 mt-2">Custodian ID: {custodianId}</p>
                                    <button 
                                        onClick={() => setView('UPLOAD')}
                                        className="mt-6 bg-white text-green-900 font-bold py-2 px-6 rounded-lg flex items-center gap-2 mx-auto hover:bg-gray-100"
                                    >
                                        Proceed to Oracle <ArrowRight size={16} />
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div>
                                        <label className="block text-xs text-gray-400 mb-1">Legal Entity Name</label>
                                        <input 
                                            value={regForm.name}
                                            onChange={e => setRegForm({...regForm, name: e.target.value})}
                                            className="w-full bg-black border border-gray-700 rounded p-3 text-white" 
                                            placeholder="e.g. GreenCarbon Custody Ltd."
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-400 mb-1">Registry Account ID (Verra/Gold Std)</label>
                                        <input 
                                            value={regForm.id}
                                            onChange={e => setRegForm({...regForm, id: e.target.value})}
                                            className="w-full bg-black border border-gray-700 rounded p-3 text-white" 
                                            placeholder="e.g. US-9988-7766"
                                        />
                                    </div>
                                    <button 
                                        onClick={handleRegister}
                                        disabled={isRegistering}
                                        className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-colors"
                                    >
                                        {isRegistering ? <Loader2 className="animate-spin" /> : 'Register On-Chain Identity'}
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                    {view === 'UPLOAD' && (
                         <div className="space-y-6 animate-fade-in">
                            <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                <UploadCloud className="text-xrpl-accent" /> Upload Reserve Proof
                            </h3>
                            <p className="text-sm text-gray-400">
                                This data feeds the <strong>Reserve Oracle</strong>. The XRPL Hook will automatically reject any minting attempts that exceed this verified reserve.
                            </p>

                            <div className="bg-gray-900/50 p-4 rounded border border-gray-800">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs text-gray-400 mb-1">Asset Ticker</label>
                                        <input 
                                            value={proofForm.ticker}
                                            onChange={e => setProofForm({...proofForm, ticker: e.target.value})}
                                            className="w-full bg-black border border-gray-700 rounded p-2 text-white font-mono uppercase" 
                                            placeholder="e.g. MCO2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-400 mb-1">Total Verified Reserve (Tons)</label>
                                        <input 
                                            type="number"
                                            value={proofForm.amount}
                                            onChange={e => setProofForm({...proofForm, amount: e.target.value})}
                                            className="w-full bg-black border border-gray-700 rounded p-2 text-white" 
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>
                                <div className="mt-4">
                                     <label className="block text-xs text-gray-400 mb-1">Proof Document (Hash/CID)</label>
                                     <div className="flex gap-2">
                                         <input 
                                            disabled
                                            value={proofForm.cid}
                                            className="flex-1 bg-black/50 border border-gray-700 rounded p-2 text-gray-500 font-mono text-sm" 
                                         />
                                         <button className="bg-gray-800 hover:bg-gray-700 text-white px-3 rounded text-xs">Browse</button>
                                     </div>
                                </div>
                            </div>

                            {uploadSuccess && (
                                <div className="bg-green-500/20 text-green-400 text-sm p-3 rounded flex items-center gap-2">
                                    <CheckCircle size={16} /> Oracle Updated Successfully. Hook will now accept mints up to {proofForm.amount}t.
                                </div>
                            )}

                            <button 
                                onClick={handleUploadProof}
                                disabled={isUploading}
                                className="w-full bg-xrpl-accent hover:bg-green-400 text-black font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-colors"
                            >
                                {isUploading ? <Loader2 className="animate-spin" /> : 'Sign & Publish to Oracle'}
                            </button>
                         </div>
                    )}
                </div>
            </div>
        </div>
    );
};