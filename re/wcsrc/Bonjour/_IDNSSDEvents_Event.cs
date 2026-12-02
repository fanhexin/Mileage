using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[ComImport]
[CompilerGenerated]
[TypeIdentifier("18fbed6d-f2b7-4ec8-a4a4-46282e635308", "Bonjour._IDNSSDEvents_Event")]
[ComEventInterface(typeof(_IDNSSDEvents), typeof(_IDNSSDEvents))]
public interface _IDNSSDEvents_Event
{
	virtual void _VtblGap1_4();

	event _IDNSSDEvents_ServiceFoundEventHandler ServiceFound;

	event _IDNSSDEvents_ServiceLostEventHandler ServiceLost;

	event _IDNSSDEvents_ServiceResolvedEventHandler ServiceResolved;

	virtual void _VtblGap2_10();

	event _IDNSSDEvents_OperationFailedEventHandler OperationFailed;
}
