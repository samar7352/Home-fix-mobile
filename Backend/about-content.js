const mongoose = require('mongoose');

const aboutContentSchema = new mongoose.Schema({
  _id: { type: String, default: 'portfolio-profile' },
  name: { type: String, required: true },
  role: { type: String, required: true },
  greeting: { type: String, required: true },
  journey: { type: String, required: true },
  approachTitle: { type: String, required: true },
  approachDescription: { type: String, required: true },
  skills: { type: [String], required: true },
  toolsTitle: { type: String, required: true },
  toolsDescription: { type: String, required: true },
  projectTitle: { type: String, required: true },
  projectDescription: { type: String, required: true },
  projectHighlights: { type: [String], required: true },
  projectUrl: { type: String, default: '' },
  serviceLabel: { type: String, required: true },
  serviceDescription: { type: String, required: true },
  serviceUrl: { type: String, required: true },
  learningNote: { type: String, required: true },
  quote: { type: String, required: true },
  quoteAuthor: { type: String, required: true },
  githubUrl: { type: String, required: true },
  linkedinUrl: { type: String, required: true },
  tools: { type: [String], required: true },
  profilePhoto: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null }
}, { timestamps: true });

const defaults = {
  _id: 'portfolio-profile',
  name: 'Mohammad Samar Anwar',
  role: 'Full-stack developer · Problem solver',
  greeting: 'Hello, and welcome.',
  journey: 'I enjoy turning thoughtful ideas into useful digital experiences. My journey in web development has grown through hands-on projects, curiosity, and a steady commitment to building things that make everyday tasks simpler. I bring a practical, problem-solving mindset to each challenge and value the perspective and momentum that come from working as a team.',
  approachTitle: 'Curiosity, craft, and a good team.',
  approachDescription: 'I like breaking complex problems into clear, useful steps. I bring a collaborative mindset to the work, share context early, and believe the strongest outcomes come from building together.',
  skills: ['Node.js', 'MongoDB', 'Express.js', 'JavaScript', 'REST APIs', 'Responsive design'],
  toolsTitle: 'Tools that help ideas take shape.',
  toolsDescription: 'A practical mix for designing, building, and improving full-stack experiences.',
  projectTitle: 'HomeFixMobile',
  projectDescription: 'A full-stack mobile repair service platform, built to make booking, tracking, and managing doorstep repairs straightforward. It brings a responsive customer experience together with secure accounts and a practical admin workspace.',
  projectHighlights: [
    'Responsive repair booking and request tracking',
    'Secure customer accounts and profile tools',
    'Admin workspace for bookings, pricing, and messages'
  ],
  projectUrl: '',
  serviceLabel: 'Explore my services',
  serviceDescription: 'Thoughtful full-stack development, clear communication, and a collaborative approach from the first idea to the finished experience.',
  serviceUrl: 'service-booking.html',
  learningNote: 'Always learning, always improving. I keep exploring new tools and better ways to build reliable, human-friendly products.',
  quote: 'Small steps, taken with curiosity, can lead to remarkable things.',
  quoteAuthor: 'A note to self',
  githubUrl: 'https://github.com/',
  linkedinUrl: 'https://www.linkedin.com/',
  tools: ['JavaScript', 'Node.js', 'MongoDB', 'Express', 'Git', 'VS Code']
};

module.exports = {
  Model: mongoose.models.AboutContent || mongoose.model('AboutContent', aboutContentSchema),
  defaults
};
