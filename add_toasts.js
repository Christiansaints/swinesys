import { readFileSync, writeFileSync, readdirSync } from 'fs';

const dir = 'src/pages';
const pages = ['BreedingStock.tsx','Mating.tsx','FarrowRecords.tsx','WeaningRecords.tsx','HealthMedication.tsx','SalesRecord.tsx','PerformanceData.tsx'];

pages.forEach(file => {
  const fp = dir + '/' + file;
  let c = readFileSync(fp, 'utf8');
  let changed = false;

  // Add success toast after fetchData() in save handler - only if not already there
  if (!c.includes("toast.success(isEditOpen ? 'Record updated!'")) {
    c = c.replace(
      /(setIsAddOpen\(false\);\n\s+setIsEditOpen\(false\);\n\s+fetchData\(\);)(\n\s+\} catch)/,
      "$1\n      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');\n    $2".replace('\n    ', '\n')
    );
    changed = true;
  }

  // Add success toast after fetchData() in delete handler
  if (!c.includes("toast.success('Record deleted.')")) {
    c = c.replace(
      /(await api\.delete\(`[^`]+`\);\n\s+fetchData\(\);)(\n\s+\} catch)/,
      "$1\n      toast.success('Record deleted.');\n    $2".replace('\n    ', '\n')
    );
    changed = true;
  }

  if (changed) {
    writeFileSync(fp, c, 'utf8');
    console.log('Updated: ' + file);
  } else {
    console.log('No change: ' + file);
  }
});
