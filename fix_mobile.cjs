const fs = require('fs');
const path = require('path');

const pagesDir = path.join(__dirname, 'src', 'pages');
const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.tsx'));

files.forEach(file => {
  const filePath = path.join(pagesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // Fix header layout
  // <div className="flex items-center justify-between"> -> <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
  // We only replace exact matches to avoid messing up other things, or we use regex for the specific header/title containers
  
  content = content.replace(/<div className="flex items-center justify-between">\s*(<(h1|CardTitle))/g, '<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">\n        $1');

  // Fix search bar layout
  content = content.replace(/<div className="flex items-center gap-2">\s*<div className="relative">\s*<Search className="absolute left-2\.5 top-2\.5 h-4 w-4 text-muted-foreground" \/>\s*<Input\s+type="search"\s+placeholder="([^"]+)"\s+className="pl-8 w-\[250px\]"/g, 
  `<div className="flex w-full sm:w-auto items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="$1"
                  className="pl-8 w-full sm:w-[250px]"`);

  // Update the filter button if present to prevent shrinking
  content = content.replace(/<Button variant="outline" size="icon">\s*<Filter/g, '<Button variant="outline" size="icon" className="shrink-0">\n                <Filter');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${file}`);
  }
});
