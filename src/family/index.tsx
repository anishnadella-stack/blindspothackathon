import { registerFamilyTool } from '../api';
import './family.css';
import { EvidencePacket } from './ui/EvidencePacket';
import { FollowUps } from './ui/FollowUps';
import { Letters } from './ui/Letters';
import { ResponseChecker } from './ui/ResponseChecker';

registerFamilyTool({ id: 'letters', title: 'Letters', description: 'Draft an editable letter from the facts in your case. You review it and send it yourself.', Component: Letters });
registerFamilyTool({ id: 'checker', title: 'Response Checker', description: 'Paste a reply you received. Lead Duty shows which of your questions it seems to answer, the dates and promises it mentions, and anything that does not match your timeline.', Component: ResponseChecker });
registerFamilyTool({ id: 'followups', title: 'Follow-ups', description: 'Open questions, your own reminders, and the dates calculated from the rule, kept separate.', Component: FollowUps });
registerFamilyTool({ id: 'packet', title: 'Evidence packet', description: 'Put your case together to share with a legal aid office or other helper.', Component: EvidencePacket });
