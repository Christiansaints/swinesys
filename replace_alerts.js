import fs from 'fs';
import path from 'path';

const dir = 'src/pages';
const files = fs.readdirSync(dir);

files.forEach(file => {
  if (file.endsWith('.tsx')) {
    const filePath = path.join(dir, file);
    let content = fs.readFileSync(filePath, 'utf8');
    
    if (content.includes('alert(')) {
      // Add import if not present
      if (!content.includes("import { toast } from 'sonner';")) {
        const importMatch = content.match(/import .* from .*;/g);
        if (importMatch && importMatch.length > 0) {
          const lastImport = importMatch[importMatch.length - 1];
          content = content.replace(lastImport, `${lastImport}\nimport { toast } from 'sonner';`);
        }
      }
      
      // Replace alert
      content = content.replace(/alert\(/g, 'toast.error(');
      
      fs.writeFileSync(filePath, content, 'utf8');
      console.log(`Updated ${file}`);
    }
  }
});
console.log('Done replacing alerts!');
