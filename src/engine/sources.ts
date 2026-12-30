export interface Source {
  id: string;
  citation: string;
  title: string;
  /** Fassung in der Zeitschrift, falls vorhanden, sonst der Preprint. */
  url: string;
  preprintUrl?: string;
  peerReviewed: boolean;
}

/** Studienverzeichnis. Alle Einträge am 29.12.2026 mit Crossref, PubMed oder SportRxiv abgeglichen. */
export const SOURCES: readonly Source[] = [
  {
    id: "S1",
    citation: "Nuzzo et al. (2024), Sports Medicine 54(2), 303–321",
    title:
      "Maximal Number of Repetitions at Percentages of the One Repetition Maximum: A Meta-Regression and Moderator Analysis of Sex, Age, Training Status, and Exercise",
    url: "https://doi.org/10.1007/s40279-023-01937-7",
    peerReviewed: true,
  },
  {
    id: "S2",
    citation: "Robinson et al. (2024), Sports Medicine 54(9), 2209–2231",
    title:
      "Exploring the Dose-Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy: A Series of Meta-Regressions",
    url: "https://doi.org/10.1007/s40279-024-02069-2",
    preprintUrl: "https://sportrxiv.org/index.php/server/preprint/view/295",
    peerReviewed: true,
  },
  {
    id: "S3",
    citation: "Refalo et al. (2024), Journal of Sports Sciences 42(1), 85–101",
    title:
      "Similar muscle hypertrophy following eight weeks of resistance training to momentary muscular failure or with repetitions-in-reserve in resistance-trained individuals",
    url: "https://doi.org/10.1080/02640414.2024.2321021",
    peerReviewed: true,
  },
  {
    id: "S4",
    citation: "Latella et al. (2024), Sports Medicine 54(3), 753–774",
    title:
      "Using Powerlifting Athletes to Determine Strength Adaptations Across Ages in Males and Females: A Longitudinal Growth Modelling Approach",
    url: "https://doi.org/10.1007/s40279-023-01962-6",
    peerReviewed: true,
  },
  {
    id: "S5",
    citation: "Plotkin et al. (2022), PeerJ 10, e14142",
    title:
      "Progressive overload without progressing load? The effects of load or repetition progression on muscular adaptations",
    url: "https://doi.org/10.7717/peerj.14142",
    peerReviewed: true,
  },
  {
    id: "S6",
    citation: "Pelland et al. (2026), Sports Medicine 56(2), 481–505",
    title:
      "The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains",
    url: "https://doi.org/10.1007/s40279-025-02344-w",
    preprintUrl: "https://sportrxiv.org/index.php/server/preprint/view/460",
    peerReviewed: true,
  },
  {
    id: "S7",
    citation: "Lopez et al. (2021), Medicine & Science in Sports & Exercise 53(6), 1206–1216",
    title:
      "Resistance Training Load Effects on Muscle Hypertrophy and Strength Gain: Systematic Review and Network Meta-analysis",
    url: "https://doi.org/10.1249/MSS.0000000000002585",
    peerReviewed: true,
  },
  {
    id: "S8",
    citation:
      "Senna et al. (2011), Journal of Strength and Conditioning Research 25(11), 3157–3162",
    title:
      "The effect of rest interval length on multi and single-joint exercise performance and perceived exertion",
    url: "https://pubmed.ncbi.nlm.nih.gov/21993029/",
    peerReviewed: true,
  },
  {
    id: "S9",
    citation: "Remmert et al. (2025), SportRxiv, Preprint",
    title:
      "Is There Too Much of a Good Thing? Meta-Regressions of the Effect of Per-Session Volume on Hypertrophy and Strength",
    url: "https://sportrxiv.org/index.php/server/preprint/view/537",
    peerReviewed: false,
  },
  {
    id: "S10",
    citation:
      "Reynolds et al. (2006), Journal of Strength and Conditioning Research 20(3), 584–592",
    title:
      "Prediction of One Repetition Maximum Strength From Multiple Repetition Maximum Testing and Anthropometry",
    url: "https://doi.org/10.1519/R-15304.1",
    peerReviewed: true,
  },
  {
    id: "S11",
    citation: "Moesgaard et al. (2022), Sports Medicine 52(7), 1647–1666",
    title:
      "Effects of Periodization on Strength and Muscle Hypertrophy in Volume-Equated Resistance Training Programs: A Systematic Review and Meta-analysis",
    url: "https://doi.org/10.1007/s40279-021-01636-1",
    peerReviewed: true,
  },
  {
    id: "S12",
    citation: "Williams et al. (2017), Sports Medicine 47(10), 2083–2100",
    title:
      "Comparison of Periodized and Non-Periodized Resistance Training on Maximal Strength: A Meta-Analysis",
    url: "https://doi.org/10.1007/s40279-017-0734-y",
    peerReviewed: true,
  },
];
