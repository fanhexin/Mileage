using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[ComImport]
[CompilerGenerated]
[Guid("21AE8D7F-D5FE-45CF-B632-CFA2C2C6B498")]
[InterfaceType(2)]
[TypeIdentifier]
public interface _IDNSSDEvents
{
	virtual void _VtblGap1_2();

	[MethodImpl(MethodImplOptions.PreserveSig | MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(3)]
	void ServiceFound([In][MarshalAs(UnmanagedType.Interface)] DNSSDService browser, [In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string serviceName, [In][MarshalAs(UnmanagedType.BStr)] string regtype, [In][MarshalAs(UnmanagedType.BStr)] string domain);

	[MethodImpl(MethodImplOptions.PreserveSig | MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(4)]
	void ServiceLost([In][MarshalAs(UnmanagedType.Interface)] DNSSDService browser, [In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string serviceName, [In][MarshalAs(UnmanagedType.BStr)] string regtype, [In][MarshalAs(UnmanagedType.BStr)] string domain);

	[MethodImpl(MethodImplOptions.PreserveSig | MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(5)]
	void ServiceResolved([In][MarshalAs(UnmanagedType.Interface)] DNSSDService service, [In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string fullname, [In][MarshalAs(UnmanagedType.BStr)] string hostname, [In] ushort port, [In][MarshalAs(UnmanagedType.Interface)] TXTRecord record);

	virtual void _VtblGap2_5();

	[MethodImpl(MethodImplOptions.PreserveSig | MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(11)]
	void OperationFailed([In][MarshalAs(UnmanagedType.Interface)] DNSSDService service, [In] DNSSDError error);
}
