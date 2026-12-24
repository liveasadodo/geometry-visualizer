import react from '../node_modules/react/LICENSE?raw';
import { version as reactVersion } from '../node_modules/react/package.json';
import reactDom from '../node_modules/react-dom/LICENSE?raw';
import { version as reactDomVersion } from '../node_modules/react-dom/package.json';
import scheduler from '../node_modules/scheduler/LICENSE?raw';
import { version as schedulerVersion } from '../node_modules/scheduler/package.json';
import zod from '../node_modules/zod/LICENSE?raw';
import { version as zodVersion } from '../node_modules/zod/package.json';

/** 配布するHTMLに含まれるOSS。ここに足りないものがあると、ビルドが失敗する(vite.config.ts) */
export const licenses = [
  { name: 'React', version: reactVersion, text: react },
  { name: 'React DOM', version: reactDomVersion, text: reactDom },
  { name: 'Scheduler', version: schedulerVersion, text: scheduler },
  { name: 'Zod', version: zodVersion, text: zod },
];
