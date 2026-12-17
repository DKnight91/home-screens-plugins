import { registerStrings } from '@/i18n';
import strings from './strings.json';
import GarbageDayModule from './GarbageDayModule';

registerStrings('modules', strings.modules);
registerStrings('core', strings.core);

export default GarbageDayModule;
