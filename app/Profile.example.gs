/** Copy to Profile.gs and fill in one person's details. Profile.gs is ignored by Git. The person below is invented. */
var PROFILE = {
  email: 'thandi.example@gmail.com',

  // Your own account, for testing. In test mode every application goes to this address, never to an employer.
  testerEmail: 'developer.example@gmail.com',

  // The ID of your Drive folder with the documents, shared with the user as Viewer.
  // They are copied into the user's own Drive the first time the app opens.
  docsFolderId: '',

  name: 'Thandi Example',
  fullName: 'Thandi Grace Example',
  phone: '000 000 0000',

  // The first question in the app. The answer decides which "study" text the letters use.
  question: {
    ask: 'Do you have your final results?', done: 'Yes, I passed everything', waiting: 'No, I am still waiting',
    title: 'Your results', doneNow: 'Your letters say that you have your degree.', waitingNow: 'Your letters say that you are waiting for your final results.'
  },
  study: {
    done: 'I hold an LLB from Example University.',
    waiting: 'I am in the final year of my LLB at Example University and am waiting for my final results.'
  },

  // Each kind of work: its name in the app, and what the letter says about it. "general" is required.
  fields: { general: 'I am not sure', commercial: 'Commercial work' },
  strengths: {
    general: 'My marks include 80% for Example Law.',
    commercial: 'My marks include 82% for Contracts.'
  },

  opening: 'I would like to serve my articles at',
  openings: [],   // { firm: /name/i, text: 'A different first sentence for this firm.' }
  work: 'I was an intern at Example Attorneys in 2025.',
  workFor: [],    // { firm: /name/i, text: 'A different paragraph for this firm.' }
  achievements: 'I was a tutor in 2026.',

  // Files are named "<name> - <label>.pdf".
  docs: { cv: 'CV', record: 'Academic record', degree: 'Degree certificate', reference: 'Reference', matric: 'Matric certificate', id: 'Certified ID copy' },

  search: {
    always: /candidate attorney|articles of clerkship|legal (intern|graduate)/i,   // titles to add every time
    words: /\b(llb|b\.?\s?com|law|legal)\b/i,                                      // titles to add unless too senior
    never: /\b(admitted|senior|partner|director|manager|\d+\s*\+?\s*(years|yrs))\b/i
  }
};
