const mongoose = require('mongoose');
const env = require('../src/config/env');
const Category = require('../src/models/Category');

// Starter values taken from examples in the PRD. Import the full frontend catalog
// here when its canonical category file is available.
const starterCategories = [
  ['Electrician', 'service', 'Home Repair', '⚡'], ['Plumber', 'service', 'Home Repair', '🔧'],
  ['Carpenter', 'service', 'Home Repair', '🪚'], ['Painter', 'service', 'Home Repair', '🎨'],
  ['AC Repair', 'service', 'Home Repair', '❄️'], ['Appliance Repair', 'service', 'Home Repair', '🛠️'],
  ['Cleaning Service', 'service', 'Cleaning', '🧹'], ['Pest Control', 'service', 'Home Maintenance', '🐜'],
  ['Grocery Store', 'shop', 'Daily Needs', '🛒'], ['Medical Store', 'shop', 'Health', '💊'],
  ['Electronics Store', 'shop', 'Electronics', '📱'], ['Hardware Store', 'shop', 'Home and Construction', '🔩'],
  ['Clothing Store', 'shop', 'Fashion', '👕'], ['Salon', 'shop', 'Lifestyle', '💇'],
  ['Automobile Repair', 'shop', 'Automobile', '🚗'], ['Education Center', 'shop', 'Education', '📚']
].map(([name, categoryType, groupName, icon]) => ({
  name, categoryType, groupName, icon, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}));

async function seed() {
  await mongoose.connect(env.MONGODB_URI);
  for (const category of starterCategories) {
    await Category.updateOne({ slug: category.slug }, { $setOnInsert: category }, { upsert: true });
  }
  console.log(`Seeded ${starterCategories.length} starter categories`);
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error('Could not seed categories:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
