import { registerStrings } from '@/i18n';
import strings from './strings.json';
import TodoistModule from './TodoistModule';

registerStrings('modules', strings.modules);

export default TodoistModule;
