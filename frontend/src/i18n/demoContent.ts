/**
 * Demo content localization (TODO_V3 #V3-1): the seeded ticket data is
 * English-only demo content, so seeded subjects/descriptions are translated
 * at render time when the UI language is Japanese. Keys are the original
 * English strings; lookups fall back to the original text.
 *
 * Only seeded demo copy is covered — user-created tickets are stored and
 * displayed in whatever language they were authored in.
 */

const JA_BY_SUBJECT_EN: Record<string, string> = {
  'Production Kubernetes Ingress 502 Bad Gateway on US-East Cluster':
    'US-EastクラスターのKubernetes Ingressで502 Bad Gateway発生（本番）',
  'Okta SSO SAML Assertion Failure Blocking Finance ERP Login':
    'Okta SSOのSAMLアサーションエラーで財務ERPログインが阻塞',
  'Tokyo & Frankfurt Split-Tunnel VPN Packet Loss > 18%':
    '東京＆フランクフルトのスプリットトンネルVPNでパケットロス18%超',
  'Suspicious PowerShell Execution Alert on HR Workstation':
    '人事ワークステーションで不審なPowerShell実行アラート',
  'MacBook Pro M3 Max Kernel Panic After macOS Endpoint Agent Update':
    'macOSエンドポイントエージェント更新後のMacBook Pro M3 Maxカーネルパニック',
  'Salesforce API Rate Limit Exceeded During Nightly Data Warehouse Sync':
    '夜間データウェアハウス同期中のSalesforce APIレート制限超過',
  'Provision Read-Only Staging Database Replica for Q4 Audit Team':
    'Q4監査チーム向け読み取り専用ステージングDBレプリカの提供',
  'Core Switch Port Flapping in Building B Server Room':
    'B棟サーバー室のコアスイッチポートフリッピング',
  'Automated Certificate Renewal Failed for Internal Wiki':
    '社内Wikiの自動証明書更新の失敗',
  'New Hire Laptop Setup Request — People Ops Coordinator':
    '新入社員ノートPCセットアップ依頼 — 人事オペレーションズ',
};

/** Translate a seeded ticket subject when the active language is Japanese. */
export function localizeDemoText(english: string, language: string): string {
  if (!language.startsWith('ja')) return english;
  return JA_BY_SUBJECT_EN[english] ?? english;
}