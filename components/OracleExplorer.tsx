import React, { useState, useEffect, useRef } from 'react';
import { mockBackend } from '../services/mockBackend';
import { OracleSyncLog } from '../types';
import { Activity, RefreshCw, Server, CheckCircle2, Clock, PauseCircle, PlayCircle } from 'lucide-react';

export const OracleExplorer: React.FC = () => {
    const [logs, setLogs] = useState<OracleSyncLog[]>([]);
    const [isRunning, setIsRunning] = useState(true);
    const logEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Initial Fetch
        setLogs(mockBackend.getOracleLogs());
        
        // Start Backend Sync if not already
        if(isRunning) mockBackend.startAutoSync();

        // UI Polling Interval
        const interval = setInterval(() => {
            if(isRunning) {
                setLogs(mockBackend.getOracleLogs());
            }
        }, 2000);

        return () => clearInterval(interval);
    }, [isRunning]);

    const toggleSync = () => {
        if(isRunning) {
            mockBackend.stopAutoSync();
        } else {
            mockBackend.startAutoSync();
        }
        setIsRunning(!isRunning);
    };

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden flex flex-col h-[300px] shadow-lg">
            {/* Header */}
            <div className="bg-gray-800/50 p-3 flex justify-between items-center border-b border-gray-700">
                <div className="flex items-center gap-2">
                    <Server size={16} className="text-blue-400" />
                    <h3 className="text-sm font-bold text-white">Oracle Auto-Sync Engine</h3>
                    <div className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${isRunning ? 'bg-green-900/30 border-green-800 text-green-400' : 'bg-red-900/30 border-red-800 text-red-400'}`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                        {isRunning ? 'LIVE' : 'STOPPED'}
                    </div>
                </div>
                
                <button 
                    onClick={toggleSync}
                    className="text-xs text-gray-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                    {isRunning ? <PauseCircle size={14} /> : <PlayCircle size={14} />}
                    {isRunning ? 'Pause Sync' : 'Resume Sync'}
                </button>
            </div>

            {/* Terminal View */}
            <div className="flex-1 bg-black/80 p-4 overflow-y-auto font-mono text-xs custom-scrollbar">
                {logs.length === 0 && (
                    <div className="text-gray-600 text-center mt-10">Waiting for sync events...</div>
                )}
                {logs.map((log) => (
                    <div key={log.id} className="mb-2 animate-fade-in flex gap-3">
                        <span className="text-gray-500 shrink-0">[{log.timestamp.toLocaleTimeString()}]</span>
                        <div className="flex-1">
                            <span className={`font-bold mr-2 ${
                                log.action === 'RESERVE_INCREASE' ? 'text-green-400' : 'text-blue-400'
                            }`}>
                                {log.action}
                            </span>
                            <span className="text-gray-300">{log.details}</span>
                        </div>
                        {log.status === 'SUCCESS' && <CheckCircle2 size={12} className="text-green-500 mt-0.5" />}
                        {log.status === 'NO_CHANGE' && <Clock size={12} className="text-gray-600 mt-0.5" />}
                    </div>
                ))}
                <div ref={logEndRef} />
            </div>
            
            {/* Footer */}
            <div className="bg-gray-800/30 p-2 text-[10px] text-gray-500 flex justify-between items-center">
                 <span>Source: Custodian API (Simulated)</span>
                 <span>Target: On-Chain Hook (Reserve Enforcement)</span>
            </div>
        </div>
    );
};