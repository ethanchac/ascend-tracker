export const vtl = (name: string, tag: string): string => {
  return `https://vtl.lol/id/${encodeURIComponent(name).replace(/%20/g, "+")}_${encodeURIComponent(tag)}`;
};

export const tracker = (name: string, tag: string): string => {
  return `https://tracker.gg/valorant/profile/riot/${encodeURIComponent(`${name}#${tag}`)}/overview`;
};
