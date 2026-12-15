const fs = require('fs');
const path = require('path');

const pagesDir = path.join(__dirname, 'src', 'pages');
const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.tsx'));

files.forEach(file => {
  const filePath = path.join(pagesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // 1. Replace main headers and card headers
  // We can just replace all instances of "flex items-center justify-between" except in specific places where it's fine (like CardHeader with text-sm)
  content = content.replace(/<div className="flex items-center justify-between">/g, '<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">');

  // 2. Fix inner CardHeaders that shouldn't wrap (e.g. the summary cards)
  // They are usually: <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
  // Which already has flex-row, so the above replace doesn't touch them! Perfect.

  // 3. Fix the search input wrappers
  // Example: <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search sow or batch..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
  content = content.replace(/<div className="relative"><Search className="absolute/g, '<div className="relative flex-1 sm:flex-initial w-full"><Search className="absolute');
  
  // Update the Input inside to take w-full on mobile
  content = content.replace(/className="pl-8 w-([0-9]+|\[\d+px\])"/g, 'className="pl-8 w-full sm:w-$1"');

  // Fix `<div className="flex gap-2 flex-wrap">` to make it span full width on mobile if it has filters
  content = content.replace(/<div className="flex gap-2 flex-wrap">/g, '<div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">');

  // Fix SelectTrigger width
  content = content.replace(/className="w-40"/g, 'className="w-full sm:w-40"');
  content = content.replace(/className="w-32"/g, 'className="w-full sm:w-32"');
  content = content.replace(/className="w-48"/g, 'className="w-full sm:w-48"');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${file}`);
  }
});
