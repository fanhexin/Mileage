using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[Guid("4085DD59-D0E1-4EFE-B6EE-DDBF7631B9C0")]
[CompilerGenerated]
[TypeIdentifier("18fbed6d-f2b7-4ec8-a4a4-46282e635308", "Bonjour.DNSSDFlags")]
public enum DNSSDFlags
{
	kDNSSDFlagsMoreComing = 1,
	kDNSSDFlagsDefault = 4,
	kDNSSDFlagsNoAutoRename = 8,
	kDNSSDFlagsShared = 0x10,
	kDNSSDFlagsUnique = 0x20,
	kDNSSDFlagsBrowseDomains = 0x40,
	kDNSSDFlagsRegistrationDomains = 0x80,
	kDNSSDFlagsLongLivedQuery = 0x100,
	kDNSSDFlagsAllowRemoteQuery = 0x200,
	kDNSSDFlagsForceMulticast = 0x400,
	kDNSSDFlagsForce = 0x800,
	kDNSSDFlagsReturnIntermediates = 0x1000,
	kDNSSDFlagsNonBrowsable = 0x2000
}
