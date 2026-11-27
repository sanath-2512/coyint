// Mock data for the demo. Photos are placeholder portraits from randomuser.me.

export interface SeedProfile {
  name: string;
  age: number;
  gender: "women" | "men";
  photo: number; // randomuser.me portrait index
  bio: string;
  location: string; // city or college
  interests: string[];
  /** How this mock user has already swiped on the logged-in user, if at all. */
  swipedMe?: "like" | "pass";
}

export const CURRENT_USER = {
  name: "Aarti",
  age: 21,
  bio: "Building things on the internet. Chai over coffee.",
  location: "Gurgaon",
  interests: ["Startups", "Music", "Travel"],
  photo_url: "https://randomuser.me/api/portraits/women/44.jpg",
};

export const SEED_PROFILES: SeedProfile[] = [
  { name: "Aarav", age: 22, gender: "men", photo: 32, bio: "Final year CS. Will debug your code for momos.", location: "IIT Delhi", interests: ["Coding", "Football", "Momos"], swipedMe: "like" },
  { name: "Ishita", age: 21, gender: "women", photo: 65, bio: "Bookstore hopper and amateur potter.", location: "Miranda House", interests: ["Books", "Pottery", "Indie music"] },
  { name: "Kabir", age: 23, gender: "men", photo: 12, bio: "Product designer. Strong opinions about fonts.", location: "Gurgaon", interests: ["Design", "Cycling", "Coffee"], swipedMe: "pass" },
  { name: "Ananya", age: 20, gender: "women", photo: 21, bio: "Debate team captain. I will win the argument.", location: "St. Stephen's College", interests: ["Debating", "Theatre", "Podcasts"], swipedMe: "like" },
  { name: "Rohan", age: 24, gender: "men", photo: 45, bio: "Weekend trekker, weekday analyst.", location: "Bangalore", interests: ["Trekking", "Photography", "Finance"] },
  { name: "Meera", age: 22, gender: "women", photo: 33, bio: "Classical dancer who secretly loves heavy metal.", location: "Mumbai", interests: ["Dance", "Metal", "Baking"] },
  { name: "Vihaan", age: 21, gender: "men", photo: 67, bio: "Cricket, chess, and cold coffee.", location: "DTU", interests: ["Cricket", "Chess", "Gaming"], swipedMe: "like" },
  { name: "Saanvi", age: 23, gender: "women", photo: 48, bio: "Med student. Yes, I can look at that mole.", location: "AIIMS Delhi", interests: ["Medicine", "Yoga", "K-dramas"] },
  { name: "Arjun", age: 25, gender: "men", photo: 75, bio: "Founder of a startup you haven't heard of yet.", location: "Gurgaon", interests: ["Startups", "Running", "Sci-fi"], swipedMe: "pass" },
  { name: "Diya", age: 20, gender: "women", photo: 12, bio: "Sketchbook always in my bag.", location: "NIFT Delhi", interests: ["Art", "Fashion", "Thrifting"] },
  { name: "Aditya", age: 22, gender: "men", photo: 22, bio: "Guitarist in a band that practises more than it performs.", location: "Pune", interests: ["Guitar", "Live music", "Biryani"], swipedMe: "like" },
  { name: "Kavya", age: 24, gender: "women", photo: 57, bio: "Data scientist. I'll predict our first date goes well.", location: "Hyderabad", interests: ["Data", "Hiking", "Board games"] },
  { name: "Reyansh", age: 21, gender: "men", photo: 51, bio: "Film club president. Ask me about Satyajit Ray.", location: "Jadavpur University", interests: ["Films", "Writing", "Football"] },
  { name: "Myra", age: 22, gender: "women", photo: 79, bio: "Marathon runner fuelled entirely by parathas.", location: "Noida", interests: ["Running", "Food", "Travel"], swipedMe: "like" },
  { name: "Ayaan", age: 23, gender: "men", photo: 86, bio: "Learning to cook one disaster at a time.", location: "Chandigarh", interests: ["Cooking", "Basketball", "Anime"] },
  { name: "Aadhya", age: 21, gender: "women", photo: 90, bio: "Economics major and stand-up comedy regular.", location: "SRCC", interests: ["Comedy", "Economics", "Concerts"], swipedMe: "pass" },
  { name: "Krishna", age: 24, gender: "men", photo: 61, bio: "Backend engineer. I like my APIs RESTful and my weekends restful.", location: "Bangalore", interests: ["Coding", "Swimming", "Sci-fi"], swipedMe: "like" },
  { name: "Tara", age: 23, gender: "women", photo: 26, bio: "Plant parent to 34 plants and counting.", location: "Goa", interests: ["Plants", "Beaches", "Surfing"] },
  { name: "Ishaan", age: 22, gender: "men", photo: 41, bio: "Photographer. I'll take your new profile pic.", location: "Ashoka University", interests: ["Photography", "Travel", "Jazz"] },
  { name: "Riya", age: 20, gender: "women", photo: 37, bio: "Law student who reads the terms and conditions.", location: "NLU Delhi", interests: ["Law", "Poetry", "Badminton"], swipedMe: "like" },
  { name: "Dhruv", age: 25, gender: "men", photo: 18, bio: "Consultant by day, DJ by night.", location: "Gurgaon", interests: ["DJing", "Gym", "Travel"] },
  { name: "Navya", age: 22, gender: "women", photo: 71, bio: "Aspiring astronaut. Currently stargazing from my terrace.", location: "IISc Bangalore", interests: ["Space", "Physics", "Sketching"] },
  { name: "Kunal", age: 23, gender: "men", photo: 29, bio: "Foodie with a spreadsheet of Delhi's best chole bhature.", location: "Delhi", interests: ["Food", "Spreadsheets", "Cricket"], swipedMe: "pass" },
  { name: "Zara", age: 21, gender: "women", photo: 15, bio: "Singer-songwriter. Open mics every Friday.", location: "Mumbai", interests: ["Singing", "Songwriting", "Coffee"] },
  { name: "Siddharth", age: 24, gender: "men", photo: 54, bio: "Mountains > beaches. Fight me.", location: "Dehradun", interests: ["Mountains", "Camping", "Books"], swipedMe: "like" },
  { name: "Pari", age: 20, gender: "women", photo: 83, bio: "Hackathon addict, 12 and counting.", location: "BITS Pilani", interests: ["Hackathons", "Robotics", "Gaming"] },
  { name: "Yash", age: 22, gender: "men", photo: 7, bio: "Amateur chef, professional taste tester.", location: "Jaipur", interests: ["Cooking", "History", "Travel"] },
  { name: "Anika", age: 23, gender: "women", photo: 52, bio: "UX researcher. I'll ask you why five times.", location: "Gurgaon", interests: ["UX", "Psychology", "Pilates"] },
  { name: "Neil", age: 21, gender: "men", photo: 91, bio: "Swimmer, quizzer, terrible at small talk.", location: "IIT Bombay", interests: ["Swimming", "Quizzing", "Music"], swipedMe: "pass" },
  { name: "Sara", age: 22, gender: "women", photo: 8, bio: "Weekend baker. My banana bread has fans.", location: "Lady Shri Ram College", interests: ["Baking", "Journaling", "Dogs"] },
  { name: "Vivaan", age: 24, gender: "men", photo: 38, bio: "Climbing walls, literally.", location: "Bangalore", interests: ["Bouldering", "Coffee", "Podcasts"] },
  { name: "Aisha", age: 21, gender: "women", photo: 94, bio: "Calligraphy and cold brew.", location: "Jamia Millia Islamia", interests: ["Calligraphy", "Cafes", "Languages"], swipedMe: "like" },
];

export function photoUrl(p: SeedProfile): string {
  return `https://randomuser.me/api/portraits/${p.gender}/${p.photo}.jpg`;
}
