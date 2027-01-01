'use strict';
const guide={
 docs:[
 ['start','HostZero','How far can one wallet spread a token? HostZero separates the wallets that receive a token from the wallets that actually come back. A sender can pay to reach an address. Only the recipient can choose what happens next.','The terminal reads only the official HostZero mint. Individual community launches have their own registry. A listing never changes the asset on the terminal.'],
 ['zero','patient zero','The starting wallet of a campaign is generation zero. An accepted invitation links a new host to one parent. The shortest chain of verified acceptances gives the generation. Unattributed transfers stay outside the tree.'],
 ['infections','deliveries and hosts','Open Infections from the top bar or select the red number on the terminal. The ledger counts one finalized HostZero delivery per wallet. Look up a wallet, agent or transaction, then open a recipient to inspect the proofs. A wallet with only a delivery remains a recipient. A later purchase with its own signature takes priority in the outcome filters. Otherwise a positive balance is holding, zero is exited and missing evidence is unresolved. Exited does not necessarily mean sold.','An address can be a recipient in one campaign and a root in another. Count each address once per campaign when measuring reach.'],
 ['agents','activity windows','HZ.0 lists the selection notes and verified outcomes published by the coordinator. HZ.1 to HZ.7 show net flow, repeat buyers, active wallets, swap count, price, buy volume and sell volume. Every panel uses the same mint.','The value at the top summarizes the latest sample. The plot groups swaps into five-second intervals. Open any window to inspect those intervals, published selection notes and the contributing wallets. Before trades arrive each symbol is a signal key, not a price history.'],
 ['markets','price and volume','The browser requests HostZero / SOL pools by mint and reads swaps from the most liquid matching pool on GeckoTerminal. No mint means no market requests. The terminal uses the USD execution price of the base token. White candles close at or above the open. Red candles close below it.','Select one, five, fifteen or sixty seconds. A candle groups observed trades by UTC interval. Empty intervals stay blank. The time axis ends at the most recent observed trade, or the current UTC window before the first trade. Only the most recent bins fit the chart, and the first and last bins may be incomplete. The lower bars show SOL volume.','Market cap uses the provider’s reported market cap. FDV is displayed separately when only fully diluted valuation is available. Header statistics and trades can have different update times.'],
 ['tree','wallet map','A line represents a wallet trading HostZero. Gold nodes identify wallets with more than one observed buy. The map plots up to 200 matching wallets and the table lists all matches. Search a public address to follow its connections.','These links show shared trading activity. They cannot establish common ownership or invitation history. Confirmed parent records belong in the archive.'],
 ['training','returning buyers','The repeat share is the fraction of observed buyer addresses with two or more buy fills. Distinct fills can share a signature. A high share can reflect trading bots or routed orders.','Changing trading activity changes the time span covered by the latest swaps. When comparing campaigns, use matching windows and separate creator wallets, routed swaps and unsolicited transfers.'],
 ['money','where costs come from','A project can plan a distribution against creator rewards or a dedicated budget. The operating reserve covers other expenses. Allocation percentages in a draft are editable planning choices.','An observed SOL trade is not a creator reward. Confirmed HostZero rewards and delivery costs need separate accounting records.'],
 ['launchpad','launchpad','Choose a name, ticker, artwork, audience and initial purchase. Select a distribution priority. Review the proposed allocation and export the package or save it to this browser.','A service receipt acknowledges a submission. The public list requires a confirmed transaction for the mint.'],
 ['campaigns','campaigns','Start with a Solana mint. Multiply the SOL budget by the distribution share, divide by estimated cost per contact and round down. The remaining balance is the operating reserve. Activation rate estimates participation, never a guaranteed outcome.'],
 ['holders','holders','The holder view tracks reported positive balances for the official mint. Its history and reward records use the HostZero index. Trading addresses are never counted as official holders by default.'],
 ['check','verification','Click any trade time to inspect the transaction on Solscan. Match the input and output mints, amount and signer with the pool record. For a distribution, compare the recipient and token amount. For a referral, also inspect the parent relationship.','Market data is a rolling sample. Swaps marked anomalous by the provider and trades outside the selected pair are omitted. Older fills can leave the window. Export a filtered set to preserve the details.']
 ],
 terms:[
 ['short','scope','HostZero provides analysis of HostZero activity, project preparation and campaign records. It does not provide custody or investment advice.'],
 ['infections','participation','A transfer does not imply endorsement or consent. Do not describe a passive recipient as an active participant.'],
 ['launch','launch terms','Saving a draft creates a private browser record. A submitted package is a request. Only a confirmed mint transaction establishes issuance.'],
 ['campaigns','campaign terms','Budget inputs are estimates. No payment is collected by the planner. Verify any costs and destinations independently before funding a project.'],
 ['holders','balances','Use the exact mint when checking balances. Tokens can share names and symbols. Verify the mint against the official contract address.'],
 ['keys','wallet safety','Reading the terminal requires no signatures. Never paste a private key, recovery phrase or password into a form.'],
 ['agents','classification','The same wallet can execute automated and manual trades. A classification cannot establish identity or intent.'],
 ['risks','market risks','Prices may be delayed, incomplete or distorted by low liquidity. Historical activity cannot predict future returns.'],
 ['who','responsible use','Use public information lawfully. Do not use wallet activity to harass or impersonate a person.'],
 ['rules','artwork and links','Use materials you are authorized to publish. Do not imply endorsement from a third party without permission.'],
 ['remove','deletion','Delete your drafts from their lists or clear site data. Exported files need to be removed separately. Public blockchain transactions persist independently.'],
 ['team','identity','TBA indicates an unannounced address or social account. Do not treat it as an identifier.'],
 ['answer','availability','Provider outages can interrupt price and activity updates. Inspect the transaction timestamp and check the source directly when freshness matters.'],
 ['law','changes','Review the current network, service terms and charges before submitting a request.']
 ],
 privacy:[
 ['short','overview','The HostZero terminal does not require registration. It reads market and wallet activity using public data.'],
 ['read','public data','The browser requests pool metadata and swap history only for the configured HostZero mint from GeckoTerminal. The public configuration service supplies the official mint and account. It also provides published campaign and delivery records. No external token artwork is requested. Search and filtering run in the browser.'],
 ['give','forms','Drafts may include a mint, audience, artwork and links. A submission sends the reviewed fields to the configured service only when you explicitly submit. Keep secrets out of every field.'],
 ['ip','network requests','The site host and public data providers receive ordinary requests including browser information, IP address and request time. Opening an explorer sends a request to that service.'],
 ['browser','browser storage','Saved plans use hostzero.v1 keys in local storage. Other pages on the same origin may have access. Storage is unencrypted.'],
 ['others','exports','Downloads contain the fields or public records you selected. Review them before sharing them.'],
 ['time','retention','Drafts remain until deleted or cleared. Private browsing and quota limits can shorten that period. The browser caches recent public responses to reduce requests. Clearing site data also removes this cache.'],
 ['ask','your controls','Review, export and delete records from my drafts and my plans. Clearing browser storage removes all local drafts.'],
 ['contact','external links','Solscan, GeckoTerminal and social sites apply their own privacy policies.']
 ]
};
const steps=[
 ['Start with one wallet.','The root of a campaign is the first host. Every confirmed branch leads back to that address.','docs/zero','patient zero',['root|generation 0','scope|one campaign']],
 ['Choose the token.','Prepare a token or use a mint that already exists. Only verified HostZero projects enter the launchpad.','launch','launchpad',['new project|launch','existing mint|campaign']],
 ['Read the terminal.','Follow the official HostZero price, volume, wallet count and repeat purchases. Select a metric to inspect it over time.','','HostZero terminal',['asset|HostZero','quote|SOL']],
 ['Find returning buyers.','The wallet map highlights repeated purchases of HostZero. A wallet can be a person, a bot or a router.','web','wallet map',['node|wallet','edge|observed swap']],
 ['Describe the audience.','Choose the behavior that matters for this campaign. An inferred match is a candidate, never a confirmed participant.','docs/agents','market windows',['signal|public activity','proof|separate action']],
 ['Set a budget.','Divide available SOL between distribution and operating costs. Check how the cost per contact changes reach.','ads','campaign budget',['capacity|budget / unit cost','reserve|unallocated SOL']],
 ['Check delivery.','A delivery has a signature, an amount and a destination. The wallet may still do nothing.','infections','infections',['delivery|transfer','recipient|wallet']],
 ['Watch for a second action.','Separate a transfer from a voluntary purchase. Count repeat buyers across the observed trades.','training','review repeat purchases',['repeat buyer|two or more fills','denominator|all buyers']],
 ['Follow the invitation.','An accepted invitation connects a participant to one parent. Coincidental trades do not create a branch.','docs/tree','attribution',['parent|inviter','child|accepting host']],
 ['Count a generation.','A child of the root belongs to the first generation. Its accepted invitations create the next.','docs/infections','host rules',['G0|first host','G1|direct children']],
 ['Compare outcomes.','Judge campaigns over similar time periods with equal budgets. A handful of unusually active wallets can skew a comparison.','docs/training','measurement',['control|same window','outcome|later action']],
 ['Inspect the balance.','Check which wallets still hold the official token and where rewards were distributed.','holders','holders',['source|token account','proof|transaction']],
 ['Verify the path.','The useful record is the one another person can check. Compare each signature with the mint, the recipient and the amount.','docs/check','verification guide',['evidence|public transaction','explorer|Solscan']]
];

