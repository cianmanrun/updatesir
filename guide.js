'use strict';
const guide={
 docs:[
 ['start','what HostZero is','How far can a token spread from one wallet? HostZero is an experiment in multi-generation distribution on Solana. A branch begins when one participant brings in another. The experiment asks which branches continue after an initial distribution.','The public token is not live. You can run the branching model, trace a path, compare strategies and prepare a launch or campaign locally.'],
 ['zero','patient zero','The starting wallet is generation zero. Its direct participants form generation one. Their participants form generation two. Each host has one parent in an attributed tree, so tracing backward ends at one root.','In the local workbook, H000 represents the root. H numbers are labels within a single run, never wallet addresses.'],
 ['infections','infections and hosts','An infection is the proposed name for a confirmed token delivery to a new destination. It says nothing about whether the recipient wanted the token. An active host requires a separate, voluntary action such as accepting an invitation.','A wallet can hold a token without being an active participant. Multiple wallets may also belong to the same person. Wallet counts are not counts of people.'],
 ['agents','selection agents','The proposed coordinator would compare shared token interests, relative discovery time, holding patterns and repeat activity. Specialist agents would investigate different branches. HZ.0 through HZ.7 describe the initial research questions.','An AI-selected connection is a hypothesis. It cannot prove a referral. Only an accepted invitation could establish a direct parent in the verified tree.'],
 ['r','reproduction rate','For a completed round, divide new direct participants by active parents in the preceding round. Eight active parents with twelve accepted children produce an observed R of 1.5. A round without parents has no defined R.','In the local model the expected R is contacts per parent multiplied by activation probability. R above one means growth in expectation. A specific branch can still end.'],
 ['tree','infection tree','Choose a square to follow its path back to the first host. White squares have descendants, red squares mark endpoints and the root, and yellow highlights the selected path.','Replay repeats the same seed and settings. New seed changes the sequence of outcomes. Each contact has one independent chance to activate. The viewer stops at eight generations or 1,500 nodes. Counts at the cap are truncated.'],
 ['training','learning from outcomes','A future evaluation would compare how many recipients took a voluntary action within the same time window and how many returned. Unconfirmed, duplicate and expired invitations should stay separate.','The training page compares fixed assumptions. It does not train a model on private wallet data. Report both the number of observations and the time window before comparing strategies.'],
 ['money','where the money goes','The proposed source of funding is creator rewards. A project could use part of those rewards to cover token distribution and transaction costs, with the rest reserved for operations and later rounds.','The planning tool uses your own inputs. Its percentages are editable examples. No fee split, payout plan or minimum holding has been activated.'],
 ['launchpad','launchpad','Choose a name, ticker, audience, artwork, trading pair and optional first purchase amount. Save the draft or download its JSON. This does not mint a token, submit metadata or reserve a ticker.','Only independently confirmed HostZero launches belong in the public list. A draft can be revised in this browser until you delete it.'],
 ['campaigns','campaigns','For an existing mint, enter a budget, cost per contact and expected participation rate. The planner rounds contact capacity down to a whole number. It cannot price a market order or quote a network fee.','The mint field checks the address format only. No budget is reserved and no transaction is sent.'],
 ['holders','holders and activity','A balance snapshot, a confirmed delivery and an active branch measure different things. The public views are empty until there is a confirmed mint and an index of its events.','The local archive stores the settings of experiments you save. They never contribute to public balances, launch counts or referral statistics.'],
 ['check','check it yourself','For a future distribution, compare the mint, recipient token account, amount and transaction status in a Solana explorer. Check the wallet that owns the recipient account. A transfer alone says nothing about how someone found a project.','For a local run, export the tree as JSON. Start at the selected node, follow the parent ID to the previous generation and repeat until H000. Each child should occur exactly once in its parent’s list.']
 ],
 terms:[
 ['short','scope','This release is a pre-launch research interface. Visitors can explore and export local experiments. It offers no token sale, distribution or custody service.'],
 ['infections','participation','A delivery would not imply endorsement or consent. Do not describe a passive recipient as an active member.'],
 ['launch','launch drafts','A draft is private to this browser. Saving it does not create a token, list a project, establish ownership or guarantee publication.'],
 ['campaigns','campaign planning','Campaign inputs are estimates only. No payment is requested or accepted. Do not send SOL to an address claiming to activate an unpublished plan.'],
 ['holders','balances','HostZero has not announced an official contract address. No balances, dividends or creator rewards are represented by the local charts.'],
 ['keys','wallet safety','No wallet is required for this release. Never enter a private key, recovery phrase or account password in a form.'],
 ['agents','inference','An inferred association cannot prove a referral or common ownership. Model output can be incomplete and should not be used to identify individuals.'],
 ['risks','limits','The model uses independent trials and fixed settings. Real networks have shared audiences, variable costs and changing behavior. The results do not predict returns.'],
 ['who','responsible use','Use the interface only where permitted. Do not misuse wallet data to harass, impersonate or target someone without their consent.'],
 ['rules','project materials','Use artwork and text you have permission to publish. Do not imply another project has approved a token or campaign.'],
 ['remove','deleting drafts','Delete local drafts from the corresponding list or clear this site’s browser storage. Exported files must be removed separately.'],
 ['team','project identity','The token contract and social account are unannounced. TBA is a status indicator, not an address.'],
 ['answer','responsibility','Check any information you export before using it elsewhere. No one can recover a draft that existed only on your device.'],
 ['law','future changes','If a live launch service opens, review its final cost, operating terms and network permissions before using it.']
 ],
 privacy:[
 ['short','overview','The browser runs the experiment on your device. No registration, wallet connection or analytics service is required.'],
 ['read','public information','The proposed research would use public transaction data. The current workbook uses only the settings you enter. It does not look up your private account history.'],
 ['give','form inputs','Drafts can contain a mint, audience text, artwork and links. The current forms do not upload these fields. Avoid sensitive personal information.'],
 ['ip','hosting','The hosting provider receives ordinary HTTP requests, which can include an IP address, browser type and request time.'],
 ['browser','browser storage','Explicitly saved plans and experiment settings are stored under hostzero.v1 keys in local storage. Other scripts on the same web origin may have access. Do not treat browser storage as a secure vault.'],
 ['others','exports','A downloaded JSON file includes the details you chose to save. Review it before sharing it with another person.'],
 ['time','retention','Drafts stay until deleted or cleared. Up to 50 recent saved experiments are kept. Private browsing and storage limits may shorten that period.'],
 ['ask','your controls','Inspect, export or delete drafts from the launchpad and campaigns tabs. Clear site data to remove all saved experiments and drafts from this browser.'],
 ['contact','contact','An official contact channel has not been announced. The header will display TBA until it is available.']
 ]
};
const steps=[
 ['One host starts the tree.','Patient zero is the first node. Everyone who joins directly through it belongs to generation one.','web','open the tree'],
 ['A project defines its audience.','A community might want to reach people who return to a token across several days. A clear description gives the selection agents something specific to test.','launch','prepare a coin'],
 ['The coordinator chooses a question.','Does a shared trading history help a branch grow? Does early discovery matter more than holding time? Each profile starts with one hypothesis.','HZ.0','meet the coordinator'],
 ['The agents compare behavior.','Two wallets might share several mints but have very different trading habits. The agents would compare historical patterns before recommending a candidate.','HZ.1','shared interests'],
 ['Creator rewards could pay for distribution.','The project would fund its own distribution. Recipients would never have to hand over spending permission to receive tokens.','docs/money','funding rules'],
 ['A delivery is only the first step.','Someone can receive a token and ignore it. The experiment separates a transfer from an intentional decision to join.','docs/infections','what counts'],
 ['An accepted invitation starts a branch.','A direct invitation and a recorded acceptance could link two participants. A prediction made by an agent would stay in a separate category.','HZ.6','direct invitations'],
 ['Each new host can reach others.','Repeat the process for the next generation. The local tree lets you explore a small network without a wallet or a payment.','web','follow a branch'],
 ['Measure the spread.','Divide new participants by active parents in the previous round. A single large branch can hide many dead ends, so look at individual paths too.','docs/r','read the formula'],
 ['Change one assumption.','Keep the seed fixed and lower the activation rate. Compare how quickly branches end when fewer contacts participate.','training','compare profiles'],
 ['Learn from mistakes.','A future agent could compare expected and observed participation after equal time windows. Changes to the scoring rules should be measured against the previous version.','docs/training','evaluation method'],
 ['Follow an existing token.','An independent community can plan a campaign around an existing mint. Estimate the number of contacts a budget might support.','ads','plan a campaign'],
 ['Keep an audit trail.','Public deliveries would need Solana transaction evidence. Local experiments have reproducible settings and exportable paths. The two records stay separate.','archive','open the archive'],
 ['Find the end of a branch.','A branch ends when no one in the next round takes part. That outcome matters just as much as growth. Save a run and revisit the point where it stopped.','docs/check','verify a path']
];
