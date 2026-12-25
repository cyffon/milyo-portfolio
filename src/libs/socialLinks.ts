export const socialLinks = {
	Twitter: 'https://twitter.com/Mi1y0',
	GitHub: 'https://github.com/cyffon',
	Qiita: 'https://qiita.com/cyffon',
};

export const profileLinks = (['GitHub', 'Twitter', 'Qiita'] as const).map((name) => ({
	name,
	url: socialLinks[name],
}));
