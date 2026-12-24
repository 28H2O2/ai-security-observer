import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterItems} from '../dist/model.js';
import {makeBriefing} from '../dist/publication.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const {items,meta}=read('dist/data/items.json');

test('12-24 分开记录真实访问、推理成本估算、受控实验和早期修复',()=>{
 const batch=items.filter(i=>i.reviewedAt==='2026-12-24');
 assert.equal(batch.length,8);
 const get=id=>batch.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-12-23','daily').total,3);
 assert.deepEqual(makeBriefing(items,'2026-12-24','daily').sections.flatMap(s=>s.itemIds),['research-microsoft-cyberstrikeai-inference']);
 assert.equal(get('research-microsoft-cyberstrikeai-inference').riskAssessment.status,'not_applicable');
 const storm=get('primary-microsoft-storm-3429');
 assert.equal(storm.occurredAt,'2026-12-18');
 assert.equal(storm.riskAssessment.activity,'in_the_wild');
 assert.equal(storm.riskAssessment.dimensions.F,null);
 assert.equal(storm.riskAssessment.score,null);
 assert.equal(get('research-arxiv-insightleak').riskAssessment.activity,'controlled_poc');
 for(const [n,day,fix] of [[128880,'11-26','1.1.3'],[130568,'11-25','1.1.2'],[130559,'11-16','1.1.2'],[158227,'11-27','0.3.0'],[158811,'10-15','1.3.73']]){
  const item=get('cve-2026-'+n);
  assert.equal(item.originalPublishedAt,'2026-'+day);
  assert.equal(item.cvePublishedAt,n===158811?'2026-12-23':'2026-12-24');
  assert.equal(item.affectedPackages[0].fixedVersion,fix);
  assert.equal(item.riskAssessment.activity,item.sourceId==='ibm'?'attack_path':'controlled_poc');
 }
 assert.ok(batch.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('12-23 分开记录公告、投递和实验，按首次披露归档',()=>{
 const batch=items.filter(i=>i.reviewedAt==='2026-12-23');
 assert.equal(batch.length,8);
 const get=id=>batch.find(i=>i.id===id);
 assert.equal(makeBriefing(batch,'2026-12-23','daily').total,2);
 for(const id of ['cve-2026-156665','cve-2026-156666']){
  const item=get(id);
  assert.equal(item.originalPublishedAt,'2026-12-23');
  assert.equal(item.affectedPackages[0].fixedVersion,'9.5.9');
  assert.equal(item.riskAssessment.activity,'attack_path');
 }
 assert.match(get('cve-2026-156665').summary,/绑定检测规则/);
 assert.match(get('cve-2026-156666').summary,/查看权限/);
 const djl=get('cve-2026-158040');
 assert.equal(djl.originalPublishedAt,'2026-09-23');
 assert.equal(djl.cvePublishedAt,'2026-12-23');
 assert.equal(djl.affectedPackages[0].fixedVersion,'0.39.0');
 assert.equal(get('cve-2026-156788').originalPublishedAt,'2026-08-02');
 assert.match(get('cve-2026-156671').affectedPackages[0].fixedVersion,/待厂商确认/);
 const skills=get('primary-jfrog-leaderboardcoup');
 assert.equal(skills.riskAssessment.activity,'observed_attempts');
 assert.equal(skills.originalPublishedAt,'2026-12-21');
 assert.match(skills.limitations,/感染人数未知/);
 assert.equal(get('research-arxiv-financial-record-completeness').riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-microsoft-artex-hosts').riskAssessment.status,'not_applicable');
 assert.ok(batch.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('12-22 中文资料与评分可读，两份日志公告归于同一漏洞',()=>{
 const reviewed=items.filter(i=>i.reviewedAt==='2026-12-22');
 assert.equal(reviewed.length,14);
 for(const i of items){
  assert.doesNotMatch(JSON.stringify(i),/\?{3,}|\uFFFD/,i.id);
 }
 const get=id=>reviewed.find(i=>i.id===id);
 const merged=get('advisory-litellm-spendlog-guardrail');
 assert.deepEqual(merged.mergedFrom,['advisory-litellm-unauth-spendlog']);
 for(const q of ['GHSA-pr9m-xfj5-j534','GHSA-w3rf-r5cc-8jcg']){
  assert.deepEqual(filterItems(items,{q}).map(i=>i.id),[merged.id]);
  assert.ok(merged.references.some(r=>r.url.endsWith(q)));
 }
 assert.equal(get('cve-2026-155803').originalPublishedAt,'2026-12-15');
 assert.equal(get('cve-2026-155803').cvePublishedAt,'2026-12-22');
 assert.equal(get('cve-2026-102336').originalPublishedAt,'2026-07-23');
 assert.equal(get('cve-2026-156489').affectedPackages[0].fixedVersion,'6.0.1');
 for(const id of ['cve-2026-155221','cve-2026-155222']){
  assert.equal(get(id).originalPublishedAt,'2026-09-01');
  assert.equal(get(id).cvePublishedAt,'2026-12-19');
 }
 assert.equal(get('primary-openai-eim1-goal-drift').riskAssessment.score,null);
 assert.equal(get('advisory-tencent-pcmgr-mcp-malware').riskAssessment.score,null);
 assert.equal(get('research-arxiv-driveinject').riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-unit42-agentic-framework-observations').riskAssessment.status,'not_applicable');
 assert.ok(reviewed.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('12-06 区分确认失陷、被拦截的探测和受控研究，保留补录条目日期',()=>{
 const added=items.filter(item=>item.reviewedAt==='2026-12-06'||item.id==='primary-pipedream-connector-credentials-compromise');
 assert.equal(added.length,5);
 const get=id=>added.find(item=>item.id===id);
 const pipedream=get('primary-pipedream-connector-credentials-compromise');
 assert.equal(pipedream.occurredAt,'2026-12-03');
 assert.equal(pipedream.originalPublishedAt,'2026-12-04');
 assert.equal(pipedream.sourceUpdatedAt,'2026-12-15');
 assert.match(pipedream.impact,/Connect 恢复.*10:59 标为已解决/);
 assert.match(pipedream.limitations,/不能据此确认 Pipedream Workflows 已恢复/);
 assert.equal(pipedream.riskAssessment.activity,'confirmed_exploitation');
 assert.equal(get('primary-perplexity-cairn-credential-probing').riskAssessment.activity,'observed_attempts');
 assert.equal(get('research-openai-anthropic-cryptography-joint-statement').riskAssessment.score,null);
 const copilot=get('cve-2026-78501');
 assert.equal(copilot.originalPublishedAt,'2026-09-17');
 assert.equal(copilot.cvePublishedAt,'2026-09-18');
 assert.equal(copilot.riskAssessment.activity,'controlled_poc');
 const markdownify=get('cve-2026-145358');
 assert.equal(markdownify.originalPublishedAt,'2026-11-28');
 assert.equal(markdownify.cvePublishedAt,'2026-12-05');
 assert.equal(markdownify.affectedPackages[0].fixedVersion,'2.0.0');
 assert.ok(added.every(item=>!item.riskAssessment.reviewed&&!item.riskAssessment.stale));
});

test('12-05 增量保留原始披露日期、版本范围和利用证据',()=>{
 const get=id=>items.find(item=>item.id===id);
 const added=items.filter(item=>item.reviewedAt==='2026-12-05');
 assert.equal(added.length,19);
 assert.ok(added.every(item=>!item.riskAssessment.reviewed&&!item.riskAssessment.stale));
 for(const [number,fixed] of [[137931,'1.78.0'],[137932,'1.71.0'],[137933,'1.81.0'],[137934,'1.81.0'],[137935,'1.74.0']]){
  const item=get('cve-2026-'+number);
  assert.equal(item.kind,'advisory');
  assert.equal(item.originalPublishedAt,'2026-12-01');
  assert.equal(item.cvePublishedAt,'2026-12-02');
  assert.equal(item.affectedPackages[0].fixedVersion,fixed);
  assert.equal(item.riskAssessment.activity,'attack_path');
 }
 const backfill=get('cve-2026-145356');
 assert.equal(backfill.originalPublishedAt,'2026-11-28');
 assert.equal(backfill.cvePublishedAt,'2026-12-05');
 assert.equal(backfill.affectedPackages[0].fixedVersion,'1.27.0');
 assert.equal(get('primary-microsoft-cyberstrikeai-isp').riskAssessment.activity,'in_the_wild');
 assert.equal(get('research-claude-code-permission-policy-replies').riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-unit42-neural-override').riskAssessment.score,null);
});

test('11-23 新 CVE 保留早期披露，评测实站尝试不等同副本利用成功',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-23');
 assert.equal(added.length,4);
 const daily=makeBriefing(items,'2026-11-23','daily');
 assert.equal(daily.total,1);
 assert.equal(get('cve-2026-147683').originalPublishedAt,'2026-11-23');
 assert.equal(get('cve-2026-147683').cvePublishedAt,'2026-12-09');
 for(const [id,date,version] of [
  ['cve-2026-134817','2026-10-26','4.2.0'],
  ['cve-2026-134803','2026-11-12','1.7.0'],
  ['cve-2026-134827','2026-11-11','3.212.0']
 ]){
  const item=get(id);
  assert.equal(item.originalPublishedAt,date);
  assert.equal(item.cvePublishedAt,'2026-11-23');
  assert.equal(item.affectedPackages[0].fixedVersion,version);
  assert.equal(item.kind,'advisory');
  assert.ok(!['in_the_wild','confirmed_exploitation'].includes(item.riskAssessment.activity));
 }
 assert.match(get('cve-2026-134803').limitations,/standard_conforming_strings=off/);
 assert.equal(get('cve-2026-134803').riskAssessment.activity,'controlled_poc');
 const incident=get('primary-epoch-trajectory-evaluation-egress');
 assert.equal(incident.originalPublishedAt,'2026-11-13');
 assert.equal(incident.kind,'incident');
 assert.deepEqual(incident.cveIds,[]);
 assert.match(incident.limitations,/Epoch 未独立核实/);
 assert.match(incident.limitations,/不是实站失陷/);
 assert.match(incident.limitations,/真实防火墙/);
 assert.equal(incident.riskAssessment.status,'not_applicable');
 assert.equal(incident.riskAssessment.score,null);
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('11-22 补录区分恶意 Git 元数据、非默认合并与实际投递证据',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-22');
 assert.equal(added.length,3);
 assert.equal(makeBriefing(items,'2026-11-22','daily').total,0);
 const config=get('advisory-mcp-git-repository-config-execution');
 const merge=get('advisory-mcp-git-merge-include-execution');
 assert.equal(config.originalPublishedAt,'2026-11-11');
 assert.equal(config.affectedPackages[0].fixedVersion,'2026.11.11');
 assert.equal(merge.originalPublishedAt,'2026-11-18');
 assert.equal(merge.affectedPackages[0].fixedVersion,'2026.11.18');
 assert.match(merge.preconditions.join(' '),/fast_forward_only=false/);
 for(const item of [config,merge]){
  assert.equal(item.kind,'advisory');
  assert.deepEqual(item.cveIds,[]);
  assert.match(item.preconditions.join(' '),/普通 clone/);
  assert.equal(item.riskAssessment.activity,'controlled_poc');
  assert.equal(item.riskAssessment.score,61);
 }
 const malware=get('primary-bitdefender-agent-repository-malware');
 assert.equal(malware.originalPublishedAt,'2026-11-17');
 assert.equal(malware.kind,'incident');
 assert.equal(malware.riskAssessment.activity,'observed_attempts');
 assert.equal(malware.riskAssessment.score,70);
 assert.match(malware.limitations,/不是受害人数/);
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('11-21 保留真实攻击、目录旁路条件与内部评测边界',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-21');
 assert.equal(added.length,3);
 assert.equal(makeBriefing(items,'2026-11-20','daily').total,5);
 assert.equal(makeBriefing(items,'2026-11-21','daily').total,1);
 const together=get('primary-together-ai-prompt-sample-leak');
 assert.equal(together.originalPublishedAt,'2026-11-21');
 assert.equal(together.occurredAt,null);
 const attack=get('primary-amazon-cairn-monai-intrusion');
 assert.equal(attack.kind,'incident');
 assert.equal(attack.occurredAt,'2026-09-08');
 assert.equal(attack.affectedPackages[0].fixedVersion,null);
 assert.match(attack.limitations,/第二所大学.*推断/);
 assert.match(attack.limitations,/10 月 19 日/);
 assert.equal(attack.riskAssessment.activity,'in_the_wild');
 assert.equal(attack.riskAssessment.score,79);
 const doc=get('cve-2026-130901');
 assert.equal(doc.originalPublishedAt,'2026-11-20');
 assert.equal(doc.cvePublishedAt,'2026-11-21');
 assert.equal(doc.affectedPackages[0].fixedVersion,'1.0.21');
 assert.match(doc.preconditions.join(' '),/DOCUMENT_BASE_DIR.*CI.*GITHUB_ACTIONS.*PYTEST_CURRENT_TEST/);
 assert.match(doc.limitations,/PNG.*不泛化/);
 assert.equal(doc.riskAssessment.activity,'attack_path');
 assert.equal(doc.riskAssessment.score,43);
 const research=get('research-openai-reasoning-extraction-defenses');
 assert.equal(research.kind,'research');
 assert.equal(research.riskAssessment.status,'not_applicable');
 assert.match(research.limitations,/不能将差异完全归因/);
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('11-20 保留可选功能、非默认清理、未知入口及对应 CVE 的 KEV 边界',()=>{
 const get=id=>items.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-11-17','daily').total,5);
 const ms=get('research-microsoft-copilot-device-code-phishing');
 assert.equal(ms.kind,'research');
 assert.equal(ms.originalPublishedAt,'2026-11-17');
 assert.equal(ms.riskAssessment.activity,'controlled_poc');
 assert.match(ms.preconditions.join(' '),/用户批准.*设备码/);
 assert.match(ms.preconditions.join(' '),/在线活动会话/);
 const py=get('cve-2026-133161');
 assert.equal(py.originalPublishedAt,'2026-11-18');
 assert.equal(py.cvePublishedAt,'2026-11-19');
 assert.equal(py.affectedPackages[0].fixedVersion,'0.70.0');
 assert.match(py.preconditions.join(' '),/strip_ansi=True/);
 assert.match(py.recommendation,/v1.*0\.4\.0.*v2/);
 const junie=get('cve-2026-133195');
 assert.equal(junie.affectedPackages[0].fixedVersion,'26.6.29');
 assert.equal(junie.riskAssessment.dimensions.F,null);
 assert.equal(junie.riskAssessment.activity,'unknown');
 assert.equal(junie.riskAssessment.score,null);
 const lite=get('expanded-litellm-guardrail-exploit-attempts');
 assert.equal(lite.originalPublishedAt,'2026-06-30');
 assert.equal(lite.sourceUpdatedAt,'2026-11-18');
 assert.equal(lite.riskAssessment.activity,'confirmed_exploitation');
 assert.equal(lite.riskAssessment.score,73);
 assert.match(lite.limitations,/不证明每条蜜罐请求成功/);
 assert.match(lite.recommendation,/1\.83\.11/);
 assert.equal(items.filter(i=>i.cveIds.includes('CVE-2026-40217')).length,1);
 assert.ok(items.filter(i=>i.reviewedAt==='2026-11-20').every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('11-19 区分行动记录、确认受害和受控研究，版本冲突与上海日期不被抹平',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-19');
 assert.equal(added.length,9);
 assert.equal(makeBriefing(items,'2026-11-19','daily').total,1);
 for(const id of ['primary-near-sglang-intrusion','primary-amazon-madpot-agent-records','primary-gtig-exploit-agent-staging']){
  assert.equal(get(id).riskAssessment.dimensions.F,null);
  assert.equal(get(id).riskAssessment.score,null);
 }
 assert.equal(get('primary-near-sglang-intrusion').originalPublishedAt,'2026-11-09');
 assert.equal(get('primary-near-sglang-intrusion').riskAssessment.activity,'confirmed_exploitation');
 assert.equal(get('primary-amazon-madpot-agent-records').riskAssessment.activity,'observed_attempts');
 assert.match(get('primary-amazon-madpot-agent-records').limitations,/拒绝了每次/);
 assert.equal(get('research-newcore-grok-background-access').riskAssessment.status,'not_applicable');
 assert.match(get('research-newcore-grok-background-access').summary,/没有读到数据/);
 const malware=get('primary-agent-framework-pypi-malware');
 assert.equal(malware.originalPublishedAt,'2026-11-17');
 assert.equal(malware.occurredAt,'2026-11-18');
 assert.equal(malware.affectedPackages[0].fixedVersion,null);
 assert.match(malware.recommendation,/避免启动.*Python 或 pip/);
 const djl=get('cve-2026-129266');
 assert.equal(djl.affectedPackages[0].fixedVersion,'0.40.0');
 assert.match(djl.limitations,/修复 0\.39\.0/);
 assert.equal(get('cve-2026-126816').affectedPackages[1].fixedVersion,null);
 assert.match(get('cve-2026-126816').recommendation,/迁移/);
 assert.match(get('cve-2026-126681').recommendation,/轮换/);
 for(const id of ['cve-2026-129266','cve-2026-126816','cve-2026-126681']){
  assert.equal(get(id).originalPublishedAt,'2026-11-16');
  assert.equal(get(id).cvePublishedAt,'2026-11-17');
 }
 const auto=get('cve-2026-130638');
 assert.equal(auto.originalPublishedAt,'2026-11-18');
 assert.equal(auto.cvePublishedAt,'2026-11-19');
 assert.match(auto.limitations,/不影响.*训练或推理 API/);
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
 assert.ok(added.every(i=>!JSON.stringify(i).includes('??')&&/[\u4e00-\u9fff]/u.test(i.title)));
});

test('11-15 补录不刷新原始日期，厂商事故、实验和 CVE 日期分别保留',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-15');
 assert.equal(added.length,4);
 assert.equal(makeBriefing(items,'2026-11-15','daily').total,0);
 const fireworks=get('primary-fireworks-notion-data-exposure');
 assert.equal(fireworks.originalPublishedAt,'2026-10-09');
 assert.equal(fireworks.sourceUpdatedAt,'2026-11-13');
 assert.equal(fireworks.kind,'incident');
 assert.equal(fireworks.riskAssessment.dimensions.F,null);
 assert.equal(fireworks.riskAssessment.score,null);
 assert.match(fireworks.limitations,/未明确哪次入侵/);
 const darktrace=get('research-darktrace-memory-store-c2');
 assert.equal(darktrace.kind,'research');
 assert.equal(darktrace.riskAssessment.activity,'controlled_poc');
 assert.match(darktrace.limitations,/无客户数据/);
 for(const id of ['cve-2026-110279','cve-2026-129130']){
  assert.equal(get(id).cvePublishedAt,'2026-11-14');
  assert.ok(get(id).originalPublishedAt<'2026-11-14');
 }
 assert.equal(get('cve-2026-110279').affectedPackages[0].fixedVersion,'1.1.1');
 assert.match(get('cve-2026-110279').limitations,/版本栏写 2\.0/);
 assert.equal(get('cve-2026-129130').affectedPackages[0].affectedRange,'= 0.21.36');
 assert.match(get('cve-2026-129130').preconditions.join(' '),/有效 bearer token/);
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('11-14 保留实际攻击、研究链与两个独立修复的边界',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-14');
 assert.equal(added.length,6);
 assert.equal(makeBriefing(items,'2026-11-14','daily').total,0);
 const railway=get('primary-railway-ai-key-theft');
 assert.equal(railway.originalPublishedAt,'2026-10-21');
 assert.equal(railway.sourceUpdatedAt,'2026-11-12');
 assert.equal(railway.riskAssessment.activity,'confirmed_exploitation');
 assert.equal(get('research-depi-codex-release-chain').kind,'research');
 assert.match(get('research-depi-codex-release-chain').limitations,/未证实.*公开 npm/);
 const cairn=get('primary-unit42-cairn-operations');
 assert.equal(cairn.riskAssessment.activity,'in_the_wild');
 assert.equal(cairn.riskAssessment.dimensions.F,null);
 assert.equal(cairn.riskAssessment.score,null);
 for(const id of ['cve-2026-100307','cve-2026-125926']){
  assert.equal(get(id).originalPublishedAt,'2026-11-11');
  assert.equal(get(id).cvePublishedAt,'2026-11-12');
  assert.equal(get(id).riskAssessment.activity,'attack_path');
 }
 assert.equal(get('cve-2026-100307').affectedPackages[0].fixedVersion,'1.25.0');
 assert.match(get('cve-2026-100307').recommendation,/升级不会清除/);
 assert.equal(get('cve-2026-125926').affectedPackages[0].fixedVersion,'1.35.0');
 assert.match(get('cve-2026-125926').recommendation,/升级不重写/);
 assert.equal(get('research-microsoft-post-training-poisoning').riskAssessment.status,'not_applicable');
 assert.ok(added.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});
test('审核日期独立于新闻日期，补录历史事件不会成为今日新闻',()=>{
 assert.equal(meta.updatedAt,read('content/review.json').reviewedAt);
 const latest=filterItems(items).find(i=>i.reviewedAt==='2026-12-13');
 assert.equal(latest.id,'cve-2026-150263');
 assert.equal(latest.originalPublishedAt,'2026-12-11');
 assert.equal(latest.cvePublishedAt,'2026-12-12');
 assert.equal(latest.reviewedAt,'2026-12-13');
 assert.equal(latest.riskAssessment.status,'scored');
 assert.equal(latest.riskAssessment.score,43);
 const iis=items.find(i=>i.id==='cve-2026-142748');
 assert.equal(iis.originalPublishedAt,'2026-12-08');
 assert.equal(iis.cvePublishedAt,'2026-12-09');
 assert.equal(iis.sourceUpdatedAt,'2026-12-14');
 assert.equal(iis.riskAssessment.activity,'confirmed_exploitation');
 assert.equal(iis.riskAssessment.score,92);
 assert.equal(makeBriefing(items,'2026-12-05','daily').total,3);
 assert.equal(makeBriefing(items,'2026-12-06','daily').total,3);
 assert.equal(makeBriefing(items,'2026-12-08','daily').total,7);
 assert.equal(makeBriefing(items,'2026-12-09','daily').total,9);
 assert.equal(makeBriefing(items,'2026-12-10','daily').total,7);
 assert.equal(makeBriefing(items,'2026-12-11','daily').total,2);
 assert.equal(makeBriefing(items,'2026-12-12','daily').total,1);
 assert.equal(makeBriefing(items,'2026-12-13','daily').total,0);
 const f5=items.find(item=>item.id==='cve-2026-144435');
 assert.equal(f5.originalPublishedAt,'2026-12-09');
 assert.equal(f5.riskAssessment.activity,'confirmed_exploitation');
 assert.equal(f5.riskAssessment.score,59);
 const letta=items.find(item=>item.id==='primary-letta-cloud-byok-api-keys-incident');
 assert.equal(letta.kind,'incident');
 assert.equal(letta.riskAssessment.score,null);
 const mcpShell=items.find(item=>item.id==='cve-2026-85735');
 assert.equal(mcpShell.originalPublishedAt,'2026-07-18');
 assert.equal(mcpShell.cvePublishedAt,'2026-12-12');
 assert.equal(mcpShell.riskAssessment.activity,'controlled_poc');
 const mcpReg=items.find(item=>item.id==='advisory-mcp-registry-auth-weakness-unauthorized-publishing');
 assert.equal(mcpReg.originalPublishedAt,'2026-12-06');
 assert.equal(mcpReg.riskAssessment.score,null);
 for(const [number,date,fix] of [[95855,'2026-07-23','0.17.0'],[95856,'2026-07-23','0.16.1'],[95857,'2026-08-07','0.19.1'],[95858,'2026-08-11','0.19.2']]){
  const advisory=items.find(item=>item.id===`cve-2026-${number}`);
  assert.equal(advisory.originalPublishedAt,date);
  assert.equal(advisory.cvePublishedAt,'2026-12-10');
  assert.equal(advisory.affectedPackages[0].fixedVersion,fix);
  assert.equal(advisory.riskAssessment.activity,'attack_path');
 }
 const maryland=items.find(item=>item.id==='primary-maryland-beacon-cyber-incident');
 assert.equal(maryland.kind,'incident');
 assert.equal(maryland.riskAssessment.score,null);
 const openclaw=items.find(item=>item.id==='research-crowdstrike-openclaw-external-content-controls');
 assert.equal(openclaw.kind,'research');
 assert.equal(openclaw.riskAssessment.activity,'controlled_poc');
 const mission=items.find(i=>i.id==='cve-2026-145604');
 assert.equal(mission.originalPublishedAt,'2026-12-05');
 assert.equal(mission.cvePublishedAt,'2026-12-06');
 assert.equal(mission.riskAssessment.activity,'attack_path');
 const incident=items.find(i=>i.id==='primary-litellm-release-compromise-october');
 assert.equal(incident.originalPublishedAt,'2026-10-21');
 assert.equal(incident.sourceUpdatedAt,'2026-10-23');
 const lite=items.find(i=>i.id==='cve-2026-145672');
 assert.equal(lite.originalPublishedAt,'2026-10-27');
 assert.equal(lite.cvePublishedAt,'2026-12-06');
 assert.equal(makeBriefing(items,'2026-10-27','daily').total,1);
 assert.equal(makeBriefing(items,'2026-10-26','daily').total,2);
});

test('今日更新保留历史日期、真实攻击与研究边界，未知利用不补零',()=>{
 assert.equal(makeBriefing(items,'2026-11-03','daily').total,6);
 const cursor=items.find(i=>i.id==='primary-cursor-claude-extension-compromise');
 assert.equal(cursor.originalPublishedAt,'2026-10-29');
 assert.equal(cursor.sourceUpdatedAt,'2026-10-30');
 assert.match(cursor.limitations,/失败/);
 const trigger=items.find(i=>i.id==='primary-trigger-env-exposure');
 assert.equal(trigger.originalPublishedAt,'2026-11-01');
 assert.equal(trigger.riskAssessment.dimensions.A,5);
 assert.equal(trigger.riskAssessment.dimensions.F,null);
 assert.equal(trigger.riskAssessment.score,null);
 for(const id of ['cve-2026-93680','cve-2026-110186','cve-2026-110192']){
  const item=items.find(i=>i.id===id);
  assert.equal(item.originalPublishedAt,'2026-10-28');
  assert.equal(item.cvePublishedAt,'2026-10-29');
  if(id==='cve-2026-93680'){
   assert.equal(item.riskAssessment.activity,'controlled_poc');
   assert.equal(item.riskAssessment.score,62);
   assert.ok(item.riskAssessment.sources.some(s=>s.url==='https://github.com/rapid7/metasploit-framework/pull/21942'));
  }else{
   assert.equal(item.riskAssessment.activity,'unknown');
   assert.equal(item.riskAssessment.score,null);
  }
 }
 assert.equal(latestStatus('primary-ncsc-ai-cni-outlook'),'not_applicable');
 assert.equal(latestStatus('research-perplexity-browsesafe-plus-plus'),'not_applicable');
 function latestStatus(id){return items.find(i=>i.id===id).riskAssessment.status;}
});

test('11月4日补录保留原日期、受控实验和未知条件，不拼接攻击后果',()=>{
 const get=id=>items.find(i=>i.id===id);
 const added=items.filter(i=>i.reviewedAt==='2026-11-04');
 assert.equal(added.length,9);
 assert.equal(makeBriefing(items,'2026-11-04','daily').total,0);
 const gitbook=get('primary-gitbook-infrastructure-credentials');
 assert.equal(gitbook.kind,'incident');assert.equal(gitbook.riskAssessment.dimensions.F,null);
 assert.equal(gitbook.riskAssessment.score,null);assert.match(gitbook.limitations,/可能|范围/);
 const surreal=get('advisory-surrealdb-mcp-statement-injection');
 assert.deepEqual(surreal.cveIds,[]);assert.equal(surreal.riskAssessment.score,null);
 const instatic=get('cve-2026-121458');
 assert.match(instatic.limitations,/0\.0\.5/);assert.match(instatic.limitations,/0\.0\.12/);
 assert.equal(instatic.riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-voluntary-servitude').kind,'research');
 assert.equal(get('research-voluntary-servitude').riskAssessment.dimensions.I,1);
 assert.equal(get('research-glow-mcphantom').riskAssessment.activity,'attack_path');
 for(const id of ['cve-2026-116635','cve-2026-120497']){
  assert.equal(get(id).originalPublishedAt,'2026-11-02');assert.equal(get(id).cvePublishedAt,'2026-11-03');
 }
 assert.match(get('cve-2026-116635').preconditions.join(' '),/--enable-write/);
 assert.match(get('cve-2026-120497').limitations,/不能访问其他本地文件或凭据/);
 assert.ok(added.every(i=>i.riskAssessment.reviewed===false));
});

test('11-10 更新保留原始披露日期，5 条早于上次审阅的资料按原日期排序',()=>{
 const expected={
  'primary-checkpoint-chatgpt-lockdown-bypass':['2026-11-05',63],
  'primary-zenity-agentcorruption-agentcore':['2026-10-08',63],
  'advisory-mcp-server-everything-env-exposure':['2026-10-25',52],
  'cve-2026-111770':['2026-10-15',52],
  'advisory-fastmcp-oauth-issuer-binding':['2026-10-20',48],
  'primary-anthropic-aisi-mythos5-assessment':['2026-10-23',null]
 };
 for(const [id,[date,score]] of Object.entries(expected)){
  const item=items.find(i=>i.id===id);
  assert.equal(item.originalPublishedAt,date,id);
  assert.equal(item.reviewedAt,'2026-11-10',id);
  assert.equal(item.riskAssessment.score,score,id);
 }
 const cve=items.find(i=>i.id==='cve-2026-111770');
 assert.equal(cve.cvePublishedAt,'2026-11-05');
 assert.deepEqual(cve.affectedPackages.map(p=>p.name),['@modelcontextprotocol/server']);
 assert.equal(items.find(i=>i.id==='primary-anthropic-aisi-mythos5-assessment').riskAssessment.status,'not_applicable');
 assert.equal(makeBriefing(items,'2026-11-05','daily').total,1);
 const oct8=makeBriefing(items,'2026-10-08','daily');
 assert.ok(oct8.sections.some(s=>s.itemIds.includes('primary-zenity-agentcorruption-agentcore')));
});

test('11-11 核验保留旧公告日期、上海 CVE 日期和未完成的外传边界',()=>{
 const get=id=>items.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-11-11','daily').total,6);
 assert.equal(get('advisory-agent-router-mcp-session-subject').originalPublishedAt,'2026-10-07');
 assert.equal(get('advisory-agent-router-mcp-session-subject').riskAssessment.activity,'attack_path');
 const dynatrace=get('cve-2026-123809');
 assert.equal(dynatrace.originalPublishedAt,'2026-06-09');
 assert.equal(dynatrace.cvePublishedAt,'2026-11-10');
 assert.match(dynatrace.riskAssessment.consequences.observed,/未成功投递/);
 assert.match(dynatrace.preconditions.join(' '),/有效连接器/);
 for(const id of ['cve-2026-125271','cve-2026-124848']){
  assert.equal(get(id).originalPublishedAt,'2026-11-10');
  assert.equal(get(id).cvePublishedAt,'2026-11-11');
  assert.equal(get(id).riskAssessment.activity,'attack_path');
 }
 assert.match(get('cve-2026-125271').limitations,/IAM/);
 assert.match(get('cve-2026-124848').recommendation,/启动一次/);
 const paper=get('research-deepmind-adaptive-injection-swarms');
 assert.equal(paper.riskAssessment.status,'not_applicable');
 assert.match(paper.limitations,/关闭.*模型外/);
 const opencode=get('primary-opencode-mcp-oauth');
 assert.equal(items.filter(i=>i.cveIds.includes('CVE-2026-119025')).length,1);
 assert.equal(opencode.originalPublishedAt,'2026-10-19');
 assert.equal(opencode.affectedPackages.length,3);
 assert.equal(opencode.riskAssessment.score,70);
 const reviewed=items.filter(i=>i.reviewedAt==='2026-11-11');
 assert.equal(reviewed.length,8);
 assert.ok(reviewed.every(i=>i.riskAssessment.reviewed===false&&!i.riskAssessment.stale));
});

test('12-14 至 15 日补核按原文日期归档，区分配置要求、真实投递和靶场实验',()=>{
 const reviewed=items.filter(i=>i.reviewedAt==='2026-12-15');
 assert.equal(reviewed.length,13);
 const get=id=>reviewed.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-12-14','daily').total,1);
 assert.equal(makeBriefing(items,'2026-12-15','daily').total,9);
 assert.equal(get('cve-2026-115487').originalPublishedAt,'2026-10-12');
 assert.equal(get('cve-2026-115487').cvePublishedAt,'2026-12-14');
 assert.match(get('cve-2026-150291').recommendation,/PORTAL_REGISTRY_ENFORCED=true/);
 assert.equal(get('cve-2026-151186').affectedPackages[0].fixedVersion,'12.11.0');
 assert.match(get('cve-2026-142748').impact,/蜜罐/);
 const serdia=get('primary-microsoft-serdia-updater');
 assert.equal(serdia.occurredAt,'2026-12-03');
 assert.equal(serdia.riskAssessment.dimensions.F,null);
 assert.equal(serdia.riskAssessment.score,null);
 assert.equal(get('primary-air-ai-hulud-repository-config').riskAssessment.activity,'in_the_wild');
 assert.equal(get('research-arxiv-swarm-containment').riskAssessment.status,'not_applicable');
 assert.ok(reviewed.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('12-16 以原始安全披露归档 Loom，区分实验、账号滥用和事件结案',()=>{
 const reviewed=items.filter(i=>i.reviewedAt==='2026-12-16');
 assert.equal(reviewed.length,16);
 const get=id=>reviewed.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-12-16','daily').total,5);
 const loom=reviewed.filter(i=>i.entities.includes('Loom for AWS'));
 assert.equal(loom.length,9);
 assert.equal(new Set(loom.map(i=>i.externalId)).size,9);
 assert.ok(loom.every(i=>i.cvePublishedAt==='2026-12-16'&&i.originalPublishedAt<'2026-12-01'&&i.riskAssessment.activity==='attack_path'));
 assert.equal(get('cve-2026-150479').originalPublishedAt,'2026-11-11');
 assert.match(get('cve-2026-150481').recommendation,/1\.10\.6.*重新部署/);
 assert.equal(get('cve-2026-135413').affectedPackages[0].fixedVersion,'1.1.9');
 assert.equal(get('cve-2026-135219').originalPublishedAt,'2026-12-15');
 assert.equal(get('primary-anthropic-gtg-23003-recruitment').kind,'incident');
 const nginx=get('research-openai-nginx-http2-evaluation');
 assert.equal(nginx.cvePublishedAt,'2026-11-18');
 assert.equal(nginx.riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-arxiv-coding-agent-guard-effects').riskAssessment.status,'not_applicable');
 assert.match(get('primary-maryland-beacon-cyber-incident').impact,/已收到停机首周/);
 assert.ok(reviewed.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});

test('12-17 区分模型投递与终端失陷，保留服务修复和编号日期',()=>{
 const reviewed=items.filter(i=>i.reviewedAt==='2026-12-17');
 assert.equal(reviewed.length,8);
 const get=id=>reviewed.find(i=>i.id===id);
 assert.equal(makeBriefing(items,'2026-12-17','daily').total,0);
 const kiro=get('cve-2026-152905');
 assert.equal(kiro.originalPublishedAt,'2026-08-14');
 assert.equal(kiro.cvePublishedAt,'2026-12-17');
 assert.equal(get('cve-2026-115499').affectedPackages[0].fixedVersion,'2026-10-09');
 assert.equal(get('cve-2026-154174').originalPublishedAt,'2026-09-30');
 assert.match(get('cve-2026-152929').limitations,/都未能移动工单/);
 for(const id of ['primary-jfrog-agent-takeout','primary-kaspersky-pickle-models']){
  assert.equal(get(id).kind,'incident');
  assert.equal(get(id).riskAssessment.activity,'observed_attempts');
  assert.equal(get(id).occurredAt,null);
 }
 assert.equal(get('research-arxiv-routeleak').riskAssessment.activity,'controlled_poc');
 assert.equal(get('research-cert-pl-kosa-csirt').riskAssessment.status,'not_applicable');
 assert.ok(reviewed.every(i=>!i.riskAssessment.reviewed&&!i.riskAssessment.stale));
});
