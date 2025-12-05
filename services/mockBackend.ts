import { Batch, TokenState, AuditLogEntry, RetirementRecord, PreAuthOrder, CarbonProject, TokenizationRequest, CustodianAccount, ReserveProof, OracleState, OracleSyncLog, BasketState, BasketReserve, VerificationStandard, FuturesContract, FuturesPosition } from '../types';

/**
 * MOCK BACKEND SERVICE
 * 
 * Simulates the microservices described in the architecture:
 * 1. Issuer Service (Batch/State mgmt)
 * 2. Audit/Compliance Service (Log hash chaining)
 * 3. Retirement Service (Merkle Anchoring)
 * 4. Settlement Engine (Pre-Auth Order holding)
 * 5. IPFS Storage Service
 * 6. Oracle Service (Reserve Proofs & Auto-Sync)
 * 7. Basket Engine (BCT-XRPL Mint/Redeem)
 * 8. Futures Engine (Leverage & Liquidation)
 */

// --- IN-MEMORY DB SIMULATION ---
let batches: Batch[] = [];
// Store full project metadata here for dynamic creations
let dynamicProjects: { project: CarbonProject; state: TokenState }[] = []; 

let auditLog: AuditLogEntry[] = [];
let retirements: RetirementRecord[] = [];
let preAuthOrders: PreAuthOrder[] = [];
let tokenizationRequests: TokenizationRequest[] = [];

// NEW: Custodian & Oracle DB
let custodians: CustodianAccount[] = [];
let reserveProofs: ReserveProof[] = [];
// Initial Oracle State (Mocking existing projects)
let oracleStates: OracleState[] = [
    { ticker: 'MCO2', verifiedReserve: 600000, mintedOnChain: 500000, lastUpdated: new Date() },
    { ticker: 'TCO2', verifiedReserve: 150000, mintedOnChain: 120000, lastUpdated: new Date() }
];
let oracleLogs: OracleSyncLog[] = [];
let oracleTimer: any = null;

// NEW: Basket DB
let basketState: BasketState = {
    ticker: 'BCT-XRPL',
    totalSupply: 50000, // Initial pre-mint for liquidity
    feeRate: 0.001, // 0.1%
    reserves: [
        { ticker: 'MCO2', amount: 30000 },
        { ticker: 'TCO2', amount: 20000 }
    ]
};

// NEW: Futures DB
let futuresContracts: FuturesContract[] = [
    {
        id: 'TCO2-DEC25',
        name: 'TCO2e-DEC25',
        underlyingTicker: 'TCO2',
        expiryDate: new Date('2025-12-31'),
        indexPrice: 8.20,
        markPrice: 8.45,
        fundingRate: 0.0001, // 0.01%
        openInterest: 125000,
        lotSize: 1
    },
    {
        id: 'MCO2-MAR26',
        name: 'MCO2e-MAR26',
        underlyingTicker: 'MCO2',
        expiryDate: new Date('2026-03-31'),
        indexPrice: 14.50,
        markPrice: 14.95,
        fundingRate: 0.00015,
        openInterest: 85000,
        lotSize: 1
    }
];
let futuresPositions: FuturesPosition[] = []; // Simple single-user store for demo

// Helper to create a fake hash
const sha256 = async (msg: string) => {
    const msgBuffer = new TextEncoder().encode(msg);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

export interface RedemptionRecord {
    certificateId: string;
    walletAddress: string;
    bctAmount: number;
    underlyingReceived: { ticker: string; amount: number }[];
    txHash: string;
    timestamp: Date;
    oracleSnapshot: string; // Hash of reserve state
}
let redemptionRecords: RedemptionRecord[] = [];

export const mockBackend = {
    // --- 0. IPFS STORAGE SERVICE ---
    
    uploadToIPFS: async (data: any): Promise<string> => {
        // Simulate upload latency
        await new Promise(resolve => setTimeout(resolve, 1500));
        const content = JSON.stringify(data);
        const hash = await sha256(content + Date.now().toString());
        return `Qm${hash.substring(0, 44)}`; // Simulate CID format
    },

    // --- 1. ISSUER SERVICE / REGISTRY SYNC ---
    
    // Initialize mock batches based on the projects config
    initBatches: (projects: CarbonProject[]) => {
        if (batches.length > 0) return; // Already init
        batches = projects.map(p => ({
            batchId: `${p.tokenTicker}-2024-A`,
            projectId: p.id,
            tokenTicker: p.tokenTicker,
            totalTons: p.availableSupply,
            issuedTons: 0,
            state: TokenState.AUTHORIZED, // Start in AUTHORIZED for demo cleanliness
            metadataCid: `QmMockHash${p.id}`,
            mrvReports: [`https://registry.verra.org/${p.id}/report.pdf`],
            created: new Date(),
            txHash: 'E5C38' + Math.random().toString(36).substring(2, 12).toUpperCase() + '...' // Fake Initial Hash
        }));

        // Sync initial oracle state
        projects.forEach(p => {
             const existing = oracleStates.find(o => o.ticker === p.tokenTicker);
             if(!existing) {
                 oracleStates.push({
                     ticker: p.tokenTicker,
                     verifiedReserve: p.availableSupply + 5000, // Slightly more than minted to show healthy gap
                     mintedOnChain: p.availableSupply,
                     lastUpdated: new Date()
                 });
             }
        });
    },

    getBatches: () => [...batches],

    // Prevent Double Issuance Check
    checkDuplication: async (ticker: string, vintage: string): Promise<boolean> => {
        await new Promise(resolve => setTimeout(resolve, 800)); // Simulate DB Query
        // Check if a batch with same ticker and vintage exists
        const exists = batches.some(b => 
            b.tokenTicker === ticker || 
            (b.batchId.includes(vintage) && b.tokenTicker === ticker)
        );
        return exists;
    },

    createBatch: async (batchData: Partial<Batch>) => {
        const newBatch: Batch = {
            batchId: batchData.batchId || `NEW-${Date.now()}`,
            projectId: batchData.projectId || 'proj-new',
            tokenTicker: batchData.tokenTicker || 'TKN',
            totalTons: batchData.totalTons || 0,
            issuedTons: 0,
            state: batchData.state || TokenState.ISSUED, // Default to ISSUED if not specified
            metadataCid: batchData.metadataCid || '',
            mrvReports: [],
            created: new Date(),
            txHash: batchData.txHash || ('MINT-' + Math.random().toString(36).substring(2, 15).toUpperCase())
        };
        batches.unshift(newBatch);
        
        // Update Oracle State (Minted on Chain increase)
        const os = oracleStates.find(o => o.ticker === newBatch.tokenTicker);
        if (os) {
            os.mintedOnChain += newBatch.totalTons;
        } else {
            oracleStates.push({
                ticker: newBatch.tokenTicker,
                verifiedReserve: 0, // Dangerous state!
                mintedOnChain: newBatch.totalTons,
                lastUpdated: new Date()
            });
        }

        await mockBackend.logEvent('ISSUANCE', newBatch.batchId, `Created new batch ${newBatch.batchId} [${newBatch.state}]`);
        return newBatch;
    },

    // New: Store Dynamic Project Metadata
    saveProject: async (project: CarbonProject, state: TokenState) => {
        // Check if exists, update if so
        const idx = dynamicProjects.findIndex(p => p.project.id === project.id);
        if (idx >= 0) {
            dynamicProjects[idx] = { project, state };
        } else {
            dynamicProjects.push({ project, state });
        }
        
        // Also ensure a batch exists for it
        const batchExists = batches.find(b => b.tokenTicker === project.tokenTicker);
        if (!batchExists) {
            await mockBackend.createBatch({
                tokenTicker: project.tokenTicker,
                totalTons: project.availableSupply,
                state: state,
                metadataCid: `CID-${project.id}`,
                projectId: project.id
            });
        } else {
            // Update existing batch state
            batchExists.state = state;
        }
    },

    // New: Get only projects that are NOT drafts (for Marketplace)
    getPublicProjects: () => {
        return dynamicProjects
            .filter(item => item.state !== TokenState.DRAFT)
            .map(item => item.project);
    },

    updateBatchState: async (batchId: string, newState: TokenState, reason: string) => {
        const batch = batches.find(b => b.batchId === batchId);
        if (!batch) throw new Error("Batch not found");
        
        const oldState = batch.state;
        batch.state = newState;
        
        // Also update the project state in dynamicProjects if applicable
        const dynProj = dynamicProjects.find(dp => dp.project.tokenTicker === batch.tokenTicker);
        if (dynProj) {
            dynProj.state = newState;
        }

        // Log to Audit Chain
        await mockBackend.logEvent('STATE_CHANGE', batchId, `Batch ${batchId} moved from ${oldState} to ${newState}. Reason: ${reason}`);
        
        return batch;
    },

    // --- 2. AUDIT / COMPLIANCE SERVICE ---
    
    logEvent: async (eventType: string, entityId: string, description: string) => {
        const prevHash = auditLog.length > 0 ? auditLog[0].payloadHash : 'GENESIS_HASH';
        const payload = JSON.stringify({ eventType, entityId, description, prevHash, ts: new Date().toISOString() });
        const newHash = await sha256(payload);

        const entry: AuditLogEntry = {
            id: `log-${Date.now()}`,
            timestamp: new Date(),
            eventType,
            entityId,
            payloadHash: newHash, // Immutable link
            description
        };
        
        auditLog.unshift(entry); // Newest first
    },

    getAuditLog: () => [...auditLog],

    getRetirements: () => [...retirements],

    // --- 3. RETIREMENT SERVICE (MERKLE ANCHORING) ---
    
    anchorRetirement: async (txHash: string, batchId: string, amount: number, holder: string, purpose: string) => {
        // 1. Generate fake Certificate ID
        const certId = `CERT-${Date.now().toString().slice(-6)}`;
        
        // 2. Simulate Merkle Tree Generation
        // In a real app, we'd take all pending retirements, hash them into a tree.
        // Here we just hash the individual record to simulate a "Leaf".
        const leafData = `${txHash}:${batchId}:${amount}:${holder}`;
        const merkleRoot = `ar://${await sha256(leafData)}`; // Simulate Arweave link

        const record: RetirementRecord = {
            certificateId: certId,
            txHash,
            batchId,
            holderAddress: holder,
            amount,
            purpose,
            timestamp: new Date(),
            merkleRoot,
            ipfsCid: `ipfs://${await sha256(certId)}` // Fake IPFS link
        };

        retirements.unshift(record);
        await mockBackend.logEvent('RETIREMENT_ANCHORED', certId, `Retirement of ${amount} tons anchored to Arweave. Root: ${merkleRoot.substring(0,10)}...`);
        
        return record;
    },

    // --- 4. SETTLEMENT ENGINE (PRE-AUTH) ---

    submitPreAuth: async (order: Omit<PreAuthOrder, 'id' | 'status'>) => {
        const newOrder: PreAuthOrder = {
            ...order,
            id: `preauth-${Date.now()}`,
            status: 'ACTIVE'
        };
        preAuthOrders.push(newOrder);
        
        await mockBackend.logEvent('PREAUTH_RECEIVED', newOrder.id, `Received delegated auth for ${order.side} ${order.amount} ${order.ticker}`);
        
        // Simulate "Matching Engine" picking it up after 3 seconds
        setTimeout(() => {
            mockBackend.fillPreAuth(newOrder.id);
        }, 3000);

        return newOrder;
    },

    fillPreAuth: async (id: string) => {
        const idx = preAuthOrders.findIndex(o => o.id === id);
        if (idx === -1) return;
        
        preAuthOrders[idx].status = 'FILLED';
        await mockBackend.logEvent('SETTLEMENT_EXECUTED', id, `Pre-Auth Order ${id} successfully settled on XRPL via Settlement Service.`);
    },

    // --- 5. TOKENIZATION REQUESTS ---

    saveTokenizationRequest: async (req: TokenizationRequest) => {
        tokenizationRequests.push(req);
        await mockBackend.logEvent('TOKEN_REQUEST', req.id, `Received tokenization request for ${req.amount} ${req.tokenTicker} from ${req.requesterAddress}`);
        return req;
    },

    getTokenizationRequests: (address: string) => {
        return tokenizationRequests.filter(req => req.requesterAddress === address);
    },

    // New: Issuer needs to see ALL requests
    getAllTokenizationRequests: () => {
        return [...tokenizationRequests];
    },

    approveRequest: async (requestId: string) => {
        const reqIndex = tokenizationRequests.findIndex(r => r.id === requestId);
        if (reqIndex === -1) throw new Error("Request not found");
        
        tokenizationRequests[reqIndex].status = 'APPROVED';
        const req = tokenizationRequests[reqIndex];
        
        await mockBackend.logEvent('TOKEN_APPROVED', req.id, `Issuer ${req.issuerName} approved tokenization. Ready for minting.`);
        return req;
    },

    // --- 6. CUSTODIAN & ORACLE SERVICES ---
    
    registerCustodian: async (name: string, externalId: string, address: string) => {
        const custodian: CustodianAccount = {
            id: `cust-${Date.now()}`,
            name,
            externalId,
            xrplAddress: address,
            status: 'VERIFIED',
            registeredAt: new Date()
        };
        custodians.push(custodian);
        await mockBackend.logEvent('CUSTODIAN_REG', custodian.id, `Custodian ${name} registered on-chain.`);
        return custodian;
    },

    getCustodians: () => [...custodians],

    uploadReserveProof: async (custodianId: string, ticker: string, totalReserve: number, cid: string) => {
        const proof: ReserveProof = {
            id: `proof-${Date.now()}`,
            custodianId,
            ticker,
            totalReserve,
            documentCid: cid,
            timestamp: new Date()
        };
        reserveProofs.unshift(proof);

        // Update Oracle State
        const state = oracleStates.find(o => o.ticker === ticker);
        if(state) {
            state.verifiedReserve = totalReserve;
            state.lastUpdated = new Date();
        } else {
            oracleStates.push({
                ticker,
                verifiedReserve: totalReserve,
                mintedOnChain: 0,
                lastUpdated: new Date()
            });
        }

        await mockBackend.logEvent('RESERVE_UPDATED', proof.id, `Oracle updated ${ticker} reserves to ${totalReserve}t based on proof from custodian.`);
        return proof;
    },

    getOracleState: (ticker: string) => {
        return oracleStates.find(o => o.ticker === ticker);
    },

    // --- AUTOMATED ORACLE ENGINE (AUTO-SYNC) ---
    startAutoSync: () => {
        if (oracleTimer) return; // Already running
        console.log("Starting Oracle Auto-Sync Engine...");
        
        oracleTimer = setInterval(() => {
            // Mock fetching "Latest Custodian Data"
            // For demo, we just verify data is fresh or slightly adjust
            
            const timestamp = new Date();
            const assets = ['MCO2', 'TCO2'];
            
            // Randomly pick an asset to check
            const targetTicker = assets[Math.floor(Math.random() * assets.length)];
            const state = oracleStates.find(o => o.ticker === targetTicker);
            
            if (state) {
                // 10% chance to simulate a "Reserve Increase" from external source
                const hasChange = Math.random() > 0.9;
                
                if (hasChange) {
                    const increase = 5000;
                    state.verifiedReserve += increase;
                    state.lastUpdated = timestamp;
                    
                    const log: OracleSyncLog = {
                        id: `sync-${Date.now()}`,
                        timestamp,
                        action: 'RESERVE_INCREASE',
                        details: `External Vault Report: ${targetTicker} increased by ${increase}t. New Total: ${state.verifiedReserve}`,
                        status: 'SUCCESS'
                    };
                    oracleLogs.unshift(log);
                } else {
                    const log: OracleSyncLog = {
                        id: `sync-${Date.now()}`,
                        timestamp,
                        action: 'SYNC_CHECK',
                        details: `Verified ${targetTicker}: Matches Custodian Ledger. No change.`,
                        status: 'NO_CHANGE'
                    };
                    oracleLogs.unshift(log);
                }
            }
            
            // Keep logs trimmed
            if (oracleLogs.length > 50) oracleLogs.pop();
            
        }, 8000); // Sync every 8 seconds
    },

    stopAutoSync: () => {
        if (oracleTimer) {
            clearInterval(oracleTimer);
            oracleTimer = null;
            console.log("Stopped Oracle Auto-Sync.");
        }
    },

    getOracleLogs: () => [...oracleLogs],

    // *** SIMULATED XRPL HOOK CHECK ***
    // This is called BEFORE minting. If it throws, the mint tx fails.
    checkHookConstraints: (ticker: string, mintAmount: number) => {
        const state = oracleStates.find(o => o.ticker === ticker);
        
        // If no oracle data exists, Hook rejects by default (safety)
        if (!state) {
            return {
                allowed: false,
                reason: "NO_ORACLE_DATA: No Verified Reserves found for this asset."
            };
        }

        const newTotal = state.mintedOnChain + mintAmount;
        if (newTotal > state.verifiedReserve) {
            return {
                allowed: false,
                reason: `OVER_ISSUANCE: Request ${mintAmount}t exceeds available gap. (Reserve: ${state.verifiedReserve}, Minted: ${state.mintedOnChain})`
            };
        }

        return { allowed: true };
    },

    // --- 7. TOKEN BASKET ENGINE ---
    
    getBasketState: (): BasketState => {
        return { ...basketState };
    },

    checkBasketEligibility: (project: CarbonProject): boolean => {
        // Rules: Verra/GS, Vintage >= 2018, No Industrial Gas (mocked by ticker exclusions)
        const isStandardValid = project.standard === VerificationStandard.VERRA || project.standard === VerificationStandard.GOLD_STANDARD;
        const isVintageValid = project.vintage >= 2018;
        return isStandardValid && isVintageValid;
    },

    mintBasketToken: async (inputs: {ticker: string, amount: number}[]) => {
        let totalInput = 0;
        
        // 1. Process and Lock Inputs
        inputs.forEach(input => {
            const existingReserve = basketState.reserves.find(r => r.ticker === input.ticker);
            if (existingReserve) {
                existingReserve.amount += input.amount;
            } else {
                basketState.reserves.push({ ticker: input.ticker, amount: input.amount });
            }
            totalInput += input.amount;
        });

        // 2. Fee Calculation
        const fee = totalInput * basketState.feeRate;
        const mintAmount = totalInput - fee;

        // 3. Mint BCT
        basketState.totalSupply += mintAmount;

        const txHash = 'MINT-BSKT-' + Math.random().toString(36).substring(7).toUpperCase();
        await mockBackend.logEvent('BASKET_MINT', txHash, `Minted ${mintAmount} BCT-XRPL backed by ${totalInput}t of underlying assets.`);

        return {
            bctMinted: mintAmount,
            feeCharged: fee,
            txHash
        };
    },

    redeemBasketToken: async (amountBCT: number, walletAddress: string = 'mock-wallet') => {
        if (amountBCT > basketState.totalSupply) throw new Error("Burn amount exceeds supply");

        // 1. Burn BCT
        basketState.totalSupply -= amountBCT;

        // 2. Calculate Output (minus fee)
        const netOutput = amountBCT * (1 - basketState.feeRate);
        const fee = amountBCT * basketState.feeRate;

        // 3. Select underlying assets (Pro-rata or random for demo)
        // Simplified: Just return "Underlying" logic message, actual balance deduction happens in xrplApi
        // We will reduce reserves proportionally
        const outputAssets: {ticker: string, amount: number}[] = [];
        
        // Simple heuristic: Reduce largest reserve first
        let remainingToDeduct = netOutput;
        const sortedReserves = [...basketState.reserves].sort((a,b) => b.amount - a.amount);

        for (const res of sortedReserves) {
            if (remainingToDeduct <= 0) break;
            const take = Math.min(res.amount, remainingToDeduct);
            
            // Update Reserve State
            const realReserve = basketState.reserves.find(r => r.ticker === res.ticker);
            if (realReserve) realReserve.amount -= take;

            outputAssets.push({ ticker: res.ticker, amount: take });
            remainingToDeduct -= take;
        }

        const txHash = 'REDEEM-BSKT-' + Math.random().toString(36).substring(7).toUpperCase();
        
        // 4. Generate Certificate Record
        const certId = `RDM-CERT-${Date.now().toString().slice(-6)}`;
        const record: RedemptionRecord = {
            certificateId: certId,
            walletAddress: walletAddress,
            bctAmount: amountBCT,
            underlyingReceived: outputAssets,
            txHash: txHash,
            timestamp: new Date(),
            oracleSnapshot: `sha256-${Date.now()}` // Mock Oracle State Hash
        };
        redemptionRecords.push(record);

        await mockBackend.logEvent('BASKET_REDEEM', txHash, `Redeemed ${amountBCT} BCT-XRPL for ${netOutput}t of underlying assets. Cert: ${certId}`);

        return record;
    },

    // --- 8. FUTURES TRADING ENGINE ---

    getFuturesContracts: () => [...futuresContracts],

    // Simulate price updates (Random Walk)
    simulateFuturesMarket: () => {
        futuresContracts.forEach(c => {
            // Fluctuate price by -0.5% to +0.5%
            const change = (Math.random() - 0.5) * 0.01;
            c.markPrice = c.markPrice * (1 + change);
            
            // Update Positions PnL
            futuresPositions.forEach(p => {
                if (p.contractName === c.name && p.status === 'OPEN') {
                    p.currentPrice = c.markPrice;
                    const priceDiff = p.currentPrice - p.entryPrice;
                    const rawPnL = priceDiff * p.size;
                    p.unrealizedPnL = p.side === 'LONG' ? rawPnL : -rawPnL;
                    
                    // Simple Liquidation Check
                    if (p.side === 'LONG' && p.currentPrice <= p.liquidationPrice) {
                        p.status = 'LIQUIDATED';
                        p.unrealizedPnL = -p.marginUsed; // Total Loss
                    } else if (p.side === 'SHORT' && p.currentPrice >= p.liquidationPrice) {
                        p.status = 'LIQUIDATED';
                        p.unrealizedPnL = -p.marginUsed;
                    }
                }
            });
        });
    },

    openFuturesPosition: async (contractId: string, side: 'LONG' | 'SHORT', size: number, leverage: number, collateral: number) => {
        const contract = futuresContracts.find(c => c.id === contractId);
        if (!contract) throw new Error("Contract not found");

        const entryPrice = contract.markPrice;
        const value = entryPrice * size;
        const requiredMargin = value / leverage;

        if (collateral < requiredMargin) throw new Error(`Insufficient Margin. Need ${requiredMargin.toFixed(2)} XRP`);

        // Calc Liquidation Price (Approximate)
        // Long: Liq = Entry * (1 - 1/Lev + MaintMarginRate)
        // Simplified: Liq = Entry * (1 - 0.9/Lev)
        let liqPrice = 0;
        if (side === 'LONG') {
            liqPrice = entryPrice * (1 - (1 / leverage) * 0.9);
        } else {
            liqPrice = entryPrice * (1 + (1 / leverage) * 0.9);
        }

        const position: FuturesPosition = {
            id: `pos-${Date.now()}`,
            contractName: contract.name,
            side,
            size,
            entryPrice,
            currentPrice: entryPrice,
            leverage,
            marginUsed: requiredMargin,
            unrealizedPnL: 0,
            liquidationPrice: liqPrice,
            status: 'OPEN'
        };
        futuresPositions.push(position);
        
        await mockBackend.logEvent('FUTURES_OPEN', position.id, `Opened ${side} ${size}x ${contract.name} @ ${entryPrice}`);
        return position;
    },

    closeFuturesPosition: async (positionId: string) => {
        const idx = futuresPositions.findIndex(p => p.id === positionId);
        if (idx === -1) throw new Error("Position not found");

        const pos = futuresPositions[idx];
        pos.status = 'CLOSED';
        
        const finalPnL = pos.unrealizedPnL;
        const returnedCapital = pos.marginUsed + finalPnL;

        futuresPositions.splice(idx, 1); // Remove from active
        
        await mockBackend.logEvent('FUTURES_CLOSE', positionId, `Closed ${pos.contractName}. PnL: ${finalPnL.toFixed(2)}`);
        
        return {
            pnl: finalPnL,
            returnedCapital: Math.max(0, returnedCapital) // Cannot return negative
        };
    },

    getPositions: () => [...futuresPositions]
};