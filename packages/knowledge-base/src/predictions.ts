import type { Claim } from "./model.ts";

export type Prediction = {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  answer: number;
  reveal: string;
  claims: string[];
};

// A guess comes before the explanation. Each fact should surprise a reader and
// leave one defensible option. Name the species when the result is from mice.
export const predictions: Prediction[] = [
  {
    id: "who-leads",
    topic: "location",
    prompt:
      "In a mouse lymph node, a B cell and a helper T cell pair up and set off together. Who leads?",
    options: [
      "The T cell leads the way",
      "The B cell leads the way",
      "They take turns in front",
    ],
    answer: 1,
    reveal:
      "The B cell leads and the helper T cell follows behind. Researchers filmed these moving pairs in lymph nodes taken from mice.",
    claims: ["C-900"],
  },
  {
    id: "nk-education",
    topic: "missing-self",
    prompt:
      "An NK cell develops without any receptor that can detect the body’s own MHC I. How does it tend to behave?",
    options: [
      "It attacks healthy cells on sight",
      "It turns into a cytotoxic T cell",
      "It responds poorly to stimulation",
    ],
    answer: 2,
    reveal:
      "It tends to respond poorly. Contact between self MHC I and inhibitory receptors also helps set how readily an NK cell reacts, a process called education.",
    claims: ["C-901"],
  },
  {
    id: "neutrophils-per-day",
    topic: "neutrophil",
    prompt: "Roughly how many neutrophils does an adult make every day?",
    options: ["About 100 billion", "About 100 million", "About 100 thousand"],
    answer: 0,
    reveal:
      "About 100 billion. Neutrophils also make up 50 to 70% of the white blood cells in circulation.",
    claims: ["C-902"],
  },
  {
    id: "basophil-histamine",
    topic: "basophil",
    prompt:
      "Basophils are among the rarest white blood cells. What do they carry that no other circulating white blood cell does?",
    options: [
      "Antibodies on their surface",
      "Enzymes in their granules",
      "Histamine in their granules",
    ],
    answer: 2,
    reveal:
      "Histamine. An allergen that links IgE on a basophil’s surface can trigger its release.",
    claims: ["C-903", "C-407"],
  },
  {
    id: "most-made-antibody",
    topic: "iga",
    prompt: "Which class of antibody does a person make the most of each day?",
    options: ["IgG", "IgA", "IgM"],
    answer: 1,
    reveal:
      "IgA. The body makes more of it each day than of all the other classes combined. Much of it guards surfaces such as the gut lining.",
    claims: ["C-904", "C-219"],
  },
  {
    id: "ninety-years-later",
    topic: "memory-b",
    prompt:
      "About 90 years after the 1918 influenza pandemic, researchers looked for matching B cells in the blood of eight survivors. What did they find?",
    options: [
      "Nearly all still had them",
      "Only one still had them",
      "None of them had any left",
    ],
    answer: 0,
    reveal:
      "Seven of the eight had circulating B cells that could make antibodies against a surface protein of the 1918 virus.",
    claims: ["C-905"],
  },
  {
    id: "mait-or-inkt",
    topic: "mait",
    prompt:
      "MAIT cells and invariant NKT cells both recognise targets that aren’t peptides. Which is more common in human blood?",
    options: [
      "Invariant NKT cells, by a wide margin",
      "The two are about equally common",
      "MAIT cells, by a wide margin",
    ],
    answer: 2,
    reveal:
      "MAIT cells. They can make up as much as 10% of the T cells in human blood, against about 0.1% for invariant NKT cells. In common laboratory mice it’s the other way round.",
    claims: ["C-906"],
  },
  {
    id: "antigen-on-hold",
    topic: "fdc",
    prompt:
      "A follicular dendritic cell holds antigen for B cells to sample. How long can it hang on?",
    options: ["Several minutes", "Several weeks", "Several hours"],
    answer: 1,
    reveal:
      "It can hold antigen for several weeks, depending on the size of the particles. B cells bind the antigen and pull it off.",
    claims: ["C-907", "C-507"],
  },
  {
    id: "where-deletion-happens",
    topic: "central-tolerance",
    prompt:
      "Developing T cells that react strongly to self can be deleted in the thymus. In mice, where does most of this seem to happen?",
    options: [
      "In the outer cortex",
      "In the inner medulla",
      "In the blood vessels",
    ],
    answer: 0,
    reveal:
      "In the cortex. Two mouse studies suggest most deletion happens at the double-positive stage, before the cells reach the medulla. The medulla removes some too.",
    claims: ["C-908", "C-442"],
  },
  {
    id: "tattoo-ink",
    topic: "macrophage",
    prompt:
      "Macrophages in the skin hold on to tattoo ink. When one of them dies in a mouse, what happens to its ink?",
    options: [
      "It drains away and fades",
      "It is broken down to water",
      "Other macrophages take it up",
    ],
    answer: 2,
    reveal:
      "Other macrophages take up the released ink. In mice this could happen again and again without the tattoo vanishing.",
    claims: ["C-909"],
  },
  {
    id: "crp-climb",
    topic: "acute-phase",
    prompt:
      "The liver makes C-reactive protein. How far can its level climb during some bacterial infections?",
    options: ["Up to twofold", "Up to 1,000-fold", "Up to tenfold"],
    answer: 1,
    reveal:
      "It can climb up to 1,000-fold. The liver responds to signals from inflamed tissue, chiefly the cytokine IL-6.",
    claims: ["C-910", "C-109"],
  },
];

export const predictionClaims: Record<string, Claim> = {
  "C-900": {
    text: "In mouse lymph nodes, antigen-engaged B cells moved ahead of the helper T cells bound to them and turned first.",
    source: "Okada et al. · PLOS Biology (2005)",
    url: "https://journals.plos.org/plosbiology/article?id=10.1371/journal.pbio.0030150",
    locator:
      "Results, Dynamics of Interactions between Antigen-Engaged B Cells and Helper T Cells, and Figure 6",
    limit:
      "Pairs were imaged about 30 hours after immunisation, using transgenic cells. This describes movement and does not show which cell controls the response.",
  },
  "C-901": {
    text: "NK cells that cannot recognise self MHC class I respond poorly when their activating receptors are stimulated.",
    source: "Bessoles et al. · Frontiers in Immunology (2014)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2014.00349/full",
    locator: "NK Cell Education, opening discussion, and Figure 1",
    limit:
      "The review draws on human and mouse studies. This describes a tendency at rest. Other signals can change how an NK cell responds.",
  },
  "C-902": {
    text: "About 100 billion neutrophils are produced each day in people. They make up 50 to 70% of circulating leukocytes.",
    source: "Kraus and Gruber · Frontiers in Immunology (2021)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2021.767175/full",
    locator:
      "§1, The Role of Neutrophils in Non-Specific Immune Defense, on production and abundance",
    limit:
      "These are approximate figures for a healthy adult. Numbers rise during many infections.",
  },
  "C-903": {
    text: "Basophils are the only circulating leukocytes that contain histamine. They make up less than 1% of leukocytes in people.",
    source: "Buckland · British Society for Immunology, Basophils",
    url: "https://www.immunology.org/public-information/bitesized-immunology/cells/basophils",
    locator: "Opening paragraphs on abundance and histamine content",
    limit:
      "This compares white blood cells in circulation. Mast cells also store histamine but live in tissues.",
  },
  "C-904": {
    text: "People produce more IgA each day than all other antibody classes combined.",
    source: "Breedveld and van Egmond · Frontiers in Immunology (2019)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2019.00553/full",
    locator: "Abstract and Structure of IgA, opening paragraph",
    limit: "This compares rates of production. IgG is more abundant in blood.",
  },
  "C-905": {
    text: "Seven of eight survivors of the 1918 influenza pandemic tested had circulating B cells that secreted antibodies binding the haemagglutinin of the 1918 virus.",
    source: "Yu et al. · Nature (2008)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2848880/",
    locator:
      "Abstract, and Results on transformed B cells from the eight donors",
    limit:
      "The B cells were grown and transformed in the laboratory before testing. The donors may also have met related viruses after 1918.",
  },
  "C-906": {
    text: "MAIT cells can make up to 10% of T cells in human blood, compared with about 0.1% for invariant NKT cells. In laboratory mouse strains invariant NKT cells are the more abundant.",
    source: "Garner, Klenerman & Provine · Frontiers in Immunology (2018)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2018.01478/full",
    locator: "Abstract and Key Characteristics, Frequency and Localization",
    limit:
      "Frequencies vary widely between people and between tissues. The figures describe blood.",
  },
  "C-907": {
    text: "Follicular dendritic cells can retain antigen on their surface for several weeks. B cells bind it with their receptors and pull on it.",
    source: "Narayanan and Hoffmann · Frontiers in Immunology (2022)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2022.898078/full",
    locator:
      "Interaction With Stromal Cells, on antigen retention, and Interaction With Antigens, on pulling forces",
    limit:
      "Retention depends on the size of the antigen particles. The passage does not name a species.",
  },
  "C-908": {
    text: "Two mouse studies suggest that most negative selection happens among double-positive thymocytes, which are found in the cortex.",
    source: "Hu, Lancaster & Ehrlich · Frontiers in Immunology (2015)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2015.00398/full",
    locator:
      "Migratory Cues and APCs Governing Cortical Negative Selection, estimates from two studies of mice lacking Bim",
    limit:
      "The two estimates differ, and both come from genetically altered mice. The proportion in people is not established here.",
  },
  "C-909": {
    text: "In mice, macrophages in the dermis hold tattoo pigment. Pigment can pass through repeated cycles of capture, release and recapture without the tattoo vanishing.",
    source: "Baranska et al. · Journal of Experimental Medicine (2018)",
    url: "https://pubmed.ncbi.nlm.nih.gov/29511065/",
    locator: "Abstract, findings on tattoo pigment particles",
    limit:
      "Only the abstract was used. Researchers removed the macrophages experimentally in mice. Turnover in human skin may differ.",
  },
  "C-910": {
    text: "C-reactive protein can increase up to 1,000-fold in some bacterial infections. Liver cells make most of it, mainly in response to IL-6.",
    source: "Sproston and Ashworth · Frontiers in Immunology (2018)",
    url: "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2018.00754/full",
    locator:
      "Abstract, and C-Reactive Protein (CRP), on synthesis and the size of the increase",
    limit: "This is an upper bound. The level alone does not identify a cause.",
  },
};
