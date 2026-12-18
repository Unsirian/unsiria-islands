import Gio from 'gi://Gio';
import System from 'system';

const dir = Gio.File.new_for_uri(import.meta.url).get_parent();
const files = [];
const children = dir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
for (let info; (info = children.next_file(null));) {
    if (info.get_name().endsWith('.test.js') && !info.get_name().startsWith('.'))
        files.push(info.get_name());
}
files.sort();

let passed = 0;
let failed = 0;
for (const file of files) {
    const {tests} = await import(`./${file}`);
    for (const [name, fn] of Object.entries(tests)) {
        try {
            await fn();
            passed++;
        } catch (e) {
            failed++;
            print(`ÉCHEC ${file} › ${name} : ${e.message}`);
        }
    }
}
print(`${passed} passed, ${failed} failed`);
System.exit(failed ? 1 : 0);
