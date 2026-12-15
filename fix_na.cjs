const fs = require('fs');
const path = require('path');

const pagesDir = path.join(__dirname, 'src', 'pages');
const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.tsx'));

files.forEach(file => {
  const filePath = path.join(pagesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  const original = content;

  // Replace explicit 'N/A' strings with empty string
  content = content.replace(/\'N\/A\'/g, "''");
  // Replace ternary returning 'N/A'
  content = content.replace(/\?:\s*''/g, '? ""'); // already empty
  // Handle patterns like ?: 'N/A' with spaces
  content = content.replace(/\?\s*[^:]+\s*:\s*'N\/A'/g, match => {
    // split at ':' keep condition part
    const parts = match.split(':');
    if (parts.length===2){
      const condition=parts[0];
      return `${condition}: ''`;
    }
    return match;
  });
  // Replace logical OR fallback N/A e.g., record.boar_id || 'N/A'
  content = content.replace(/\|\|\s*'N\/A'/g, "|| ''");
  // Replace fallback 'N/A' inside template literals
  content = content.replace(/\`([^\`]*?)N\/A([^\`]*)\`/g, (m, p1, p2)=>`\`${p1}${p2}\``);

  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Updated', file);
  }
});
