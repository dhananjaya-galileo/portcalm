export const canRead = (permissions: any, moduleCode: string) => {
  return permissions?.[moduleCode]?.canRead === true;
};

export const canWrite = (permissions: any, moduleCode: string) => {
  return permissions?.[moduleCode]?.canWrite === true;
};
