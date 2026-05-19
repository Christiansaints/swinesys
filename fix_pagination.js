import { readFileSync, writeFileSync } from 'fs';

const pages = [
  'src/pages/WeaningRecords.tsx',
  'src/pages/SalesRecord.tsx', 
  'src/pages/PerformanceData.tsx',
  'src/pages/IncomeExpenditure.tsx',
  'src/pages/HealthMedication.tsx',
  'src/pages/FeedingSchedule.tsx',
  'src/pages/FarrowRecords.tsx',
  'src/pages/BreedingDates.tsx',
];

pages.forEach(fp => {
  let c = readFileSync(fp, 'utf8');
  
  if (c.includes('ITEMS_PER_PAGE') && !c.includes('const ITEMS_PER_PAGE')) {
    // Insert the constant before the export default function line
    c = c.replace(
      /^(export default function)/m,
      "const ITEMS_PER_PAGE = 8;\n\n$1"
    );
    writeFileSync(fp, c, 'utf8');
    console.log('Fixed: ' + fp);
  } else if (c.includes('const ITEMS_PER_PAGE')) {
    console.log('Already has it: ' + fp);
  } else {
    console.log('No usage: ' + fp);
  }
});
console.log('Done!');
