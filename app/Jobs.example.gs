/** Copy to Jobs.gs. The first jobs on the list, loaded once. These employers are invented. */
var FIRST_JOBS = [
  { firm: 'Willow Law Clinic', role: 'Candidate attorney', city: 'Pretoria', intake: '2027', link: 'https://example.com/willow', also: 'https://lawtutorsa.co.za/job/candidate-attorney-willow/', closing: '2099-01-10' },
  { firm: 'Birch Attorneys', role: 'Candidate attorney', city: 'Alberton', intake: '2027', to: 'jobs@birch.example.com', link: 'https://example.com/birch', closing: '2099-01-15', docs: 'cv,record,matric,id', note: 'They want fluent English and Afrikaans.' },
  // auto: 'yes' lets automatic mode send this one without asking. Leave it out when the user must check something first.
  { firm: 'Harbour & Lane', auto: 'yes', role: 'Candidate attorney', city: 'Pretoria', to: 'careers@harbour.example.com', link: 'https://example.com/harbour', docs: 'cv', focus: 'commercial' },
  { firm: 'Stone Incorporated', auto: 'yes', role: 'Articles of clerkship', city: 'Sandton', intake: '2028', to: 'articles@stone.example.com', link: 'https://example.com/stone', docs: 'cv,record', focus: 'commercial' },
  { firm: 'Example Personnel', role: 'Candidate attorney 2027', city: 'Pretoria East', link: 'https://example.com/personnel' },
  { firm: 'Maple Legal', role: 'Candidate attorney', city: 'Midrand', link: 'https://example.com/maple' },
  { firm: 'Fern Attorneys', role: 'Candidate attorney', city: 'Centurion', link: 'https://example.com/fern' }
];
