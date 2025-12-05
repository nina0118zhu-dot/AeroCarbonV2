// Data Models based on the Carbon Credit Lifecycle

declare global {
  interface Window {
    xrpl: any;
  }
}

export enum VerificationStandard {
  VERRA = 'Verra VCS',
  GOLD_STANDARD = 'Gold Standard',
  GCC = 'GCC',
  ACR = 'American Carbon Registry'
}

export enum IssuerName {
  TOUCAN = 'Toucan Protocol',
  FLOWCARBON = 'Flowcarbon',
  KLIMA = 'KlimaDAO',
  MOSS = 'Moss.Earth',
  CELO = 'Celo Carbon'
}

// --- TOKEN LIFECYCLE STATES (State Machine) ---
export enum TokenState {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED', // On-chain but not active
  AUTHORIZED = 'AUTHORIZED', // Registry confirmed, tradeable
  SUSPENDED = 'SUSPENDED', // Frozen by registry
  LOCKED = 'LOCKED', // Reserved for retirement
  RETIRED = 'RETIRED', // Burned
  REVOKED = 'REVOKED' // Governance action
}

export interface Batch {
  batchId: string;
  projectId: string; // Links to CarbonProject
  tokenTicker: string;
  totalTons: number;
  issuedTons: number;
  state: TokenState;
  metadataCid: string; // IPFS CID
  mrvReports: string[]; // Links to docs
  created: Date;
  txHash?: string; // Chain Transaction Hash for PDF Proof
}

export interface CarbonProject {
  id: string;
  name: string;
  description: string;
  location: string;
  vintage: number;
  standard: VerificationStandard;
  issuer: IssuerName;
  issuerAddress: string; // XRPL Address of the issuer
  tokenTicker: string;
  pricePerTon: number;
  availableSupply: number;
  imageUrl: string;
  trustlineRequired: boolean;
}

export interface WalletPortfolioItem {
  ticker: string;
  amount: number;
  avgBuyPrice: number;
  currentValue: number;
}

export interface OpenOrder {
  id: string;
  ticker: string;
  type: 'BUY' | 'SELL';
  price: number;
  amount: number;
  remaining: number;
  timestamp: Date;
}

// --- PRE-AUTH SETTLEMENT ---
export interface PreAuthOrder {
  id: string;
  userId: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  amount: number;
  limitPrice: number;
  expiry: Date;
  signature: string; // Delegated signature simulation
  status: 'ACTIVE' | 'FILLED' | 'REVOKED';
}

// --- RETIREMENT & PROOFS ---
export interface RetirementRecord {
  certificateId: string;
  txHash: string;
  batchId: string;
  holderAddress: string;
  amount: number;
  purpose: string;
  timestamp: Date;
  merkleRoot: string; // Anchor to Arweave/IPFS
  ipfsCid: string; // Link to PDF/JSON
}

export interface AuditLogEntry {
  id: string;
  timestamp: Date;
  eventType: string; // e.g., 'ISSUANCE', 'STATE_CHANGE', 'RETIREMENT'
  entityId: string; // BatchID or TxHash
  payloadHash: string; // Immutable chain hash
  description: string;
}

// --- FUTURES & RISK TYPES ---
export interface FuturesContract {
  id: string;
  name: string; // e.g. TCO2e-DEC25
  underlyingTicker: string;
  expiryDate: Date;
  indexPrice: number; // Spot price
  markPrice: number; // Futures price
  fundingRate: number; // 8-hour rate
  openInterest: number;
  lotSize: number;
}

export interface FuturesPosition {
  id: string;
  contractName: string;
  side: 'LONG' | 'SHORT';
  size: number;
  entryPrice: number;
  currentPrice: number;
  leverage: number;
  marginUsed: number;
  unrealizedPnL: number;
  liquidationPrice: number;
  status: 'OPEN' | 'CLOSED' | 'LIQUIDATED';
}

export interface WalletInfo {
  address: string;
  xrpBalance: number;
  assets: WalletPortfolioItem[];
  trustlines: string[];
  transactions: Transaction[];
  openOrders: OpenOrder[];
  // Futures Data
  futuresPositions: FuturesPosition[];
  totalEquity?: number;
  marginRatio?: number;
  freeCollateral?: number;
}

export interface Transaction {
  id: string;
  type: 'BUY' | 'SELL' | 'RETIRE' | 'TRUSTLINE_SET' | 'RECEIVE' | 'CANCEL_ORDER' | 'BASKET_MINT' | 'BASKET_REDEEM' | 'FUTURES_OPEN' | 'FUTURES_CLOSE';
  ticker: string;
  amount?: number;
  price?: number;
  hash: string;
  timestamp: Date;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
  memo?: any; // Parsed JSON memo
}

export interface Order {
  id: string;
  price: number;
  amount: number;
  total: number;
  type: 'buy' | 'sell';
}

export interface TokenizationRequest {
    id: string;
    requesterAddress: string;
    issuerName: IssuerName;
    projectName: string;
    vintage: string;
    amount: number;
    tokenTicker: string;
    documentsCid: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    timestamp: Date;
}

// --- CUSTODIAN & ORACLE TYPES ---
export interface CustodianAccount {
  id: string;
  name: string;
  externalId: string; // e.g., Verra ID
  xrplAddress: string;
  status: 'PENDING' | 'VERIFIED';
  registeredAt: Date;
}

export interface ReserveProof {
  id: string;
  custodianId: string;
  ticker: string; // Which asset this supports
  totalReserve: number; // The new total verified amount on the ground
  documentCid: string;
  timestamp: Date;
}

export interface OracleState {
  ticker: string;
  verifiedReserve: number; // Total tons proven off-chain
  mintedOnChain: number;   // Total tons minted on XRPL
  lastUpdated: Date;
}

export interface OracleSyncLog {
  id: string;
  timestamp: Date;
  action: string;
  details: string;
  status: 'SUCCESS' | 'NO_CHANGE' | 'ERROR';
}

// --- TOKEN BASKET TYPES ---
export interface BasketReserve {
  ticker: string;
  amount: number;
  projectDetails?: CarbonProject;
}

export interface BasketState {
  ticker: string; // e.g., 'BCT-XRPL'
  totalSupply: number;
  reserves: BasketReserve[];
  feeRate: number; // e.g. 0.001 for 0.1%
}

// --- YUYANJI AI AUDITOR TYPES ---
export interface YuyanjiAuditResult {
  summary: string;
  riskScore: number; // 0-100
  complianceHealth: 'GREEN' | 'YELLOW' | 'RED';
  issues: string[];
  recommendations: string[];
  hookAnalysis: string;
}

export type TabView = 'MARKETPLACE' | 'PORTFOLIO' | 'ISSUER_PORTAL' | 'COMPLIANCE' | 'AUDIT' | 'CUSTODIAN';
export type TradeMode = 'AMM_SWAP' | 'CLOB_EXCHANGE';

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  isAuditReport?: boolean;
}

// --- PDF & QR Payload Types ---
export type QrType = 'MINT_CERT' | 'RETIREMENT_CERT';

export interface QrPayload {
  type: QrType;
  version: string;
  contract: 'XRPL';
  network: 'TESTNET';
  data: {
    tokenId: string; // Ticker
    batchId?: string;
    amount: number;
    txHash: string;
    timestamp: string;
    status: 'ISSUED' | 'RETIRED';
    meta?: any;
  }
}